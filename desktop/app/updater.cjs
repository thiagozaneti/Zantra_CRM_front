const fs = require('node:fs');
const { access, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { Transform, Writable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { appDirectory, readRelease, maxManifestBytes } = require('./update-protocol.cjs');

const feed = '/api/desktop/update';
const updateTimeout = 20 * 60 * 1000;

function makeUpdateRequest(net, session, origin) {
  return (endpoint, handle, timeout) => new Promise((resolve, reject) => {
    const request = net.request({ url: origin + endpoint, session, credentials: 'include', redirect: 'error' });
    request.setHeader('Cache-Control', 'no-cache');
    request.on('login', (_info, callback) => callback());
    const timer = setTimeout(() => { reject(new Error('Tempo limite da atualização.')); request.abort(); }, timeout);
    const fail = (error) => { clearTimeout(timer); reject(error); };
    request.on('abort', () => fail(new Error('Download cancelado.')));
    request.on('error', fail);
    request.once('response', (response) => {
      if (response.statusCode !== 200) {
        clearTimeout(timer);
        const status = response.statusCode;
        if ([401, 403, 404].includes(status)) resolve(null);
        else reject(new Error(`Servidor de atualizações indisponível (HTTP ${status}).`));
        request.abort();
        return;
      }
      Promise.resolve().then(() => handle(response)).then((result) => {
        clearTimeout(timer);
        resolve(result);
      }, (error) => { fail(error); request.abort(); });
    });
    request.end();
  });
}

async function collect(stream, limit) {
  let length = 0;
  const chunks = [];
  await pipeline(stream, new Writable({
    write(chunk, _encoding, next) {
      length += chunk.length;
      if (length > limit) return next(new Error('Manifesto excede o limite.'));
      chunks.push(chunk);
      next();
    },
  }));
  return Buffer.concat(chunks);
}

async function isVerified(file, release) {
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size !== release.size) return false;
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return hash.digest('hex') === release.sha256;
  } catch { return false; }
}

async function download(request, release, file) {
  const directory = await mkdtemp(path.join(path.dirname(file), '.download-'));
  const temp = path.join(directory, 'package.part');
  try {
    const result = await request(`${feed}/packages/${release.name}`, async (response) => {
      let bytes = 0;
      const hash = createHash('sha256');
      await pipeline(response, new Transform({
        transform(chunk, _encoding, next) {
          bytes += chunk.length;
          if (bytes > release.size) return next(new Error('Pacote excede o tamanho anunciado.'));
          hash.update(chunk);
          next(null, chunk);
        },
      }), fs.createWriteStream(temp, { flags: 'wx' }));
      if (bytes !== release.size || hash.digest('hex') !== release.sha256) throw new Error('Integridade do pacote inválida.');
      return true;
    }, updateTimeout);
    if (!result) return false;
    await rename(temp, file);
    return true;
  } finally { await rm(directory, { recursive: true, force: true }).catch(() => {}); }
}

function unpack(file) {
  return new Promise((resolve, reject) => {
    execFile(file, ['/S'], { windowsHide: true, timeout: 5 * 60 * 1000, shell: false }, (error) => error ? reject(error) : resolve());
  });
}

function makeUpdater({ request, publicKey, version, target, installRoot, cache, runInstaller = unpack }) {
  let ready;
  let pending;
  let failedVersion;
  async function check() {
    const manifest = await request(`${feed}/manifest`, (stream) => collect(stream, maxManifestBytes), 12_000);
    if (!manifest) return;
    const release = readRelease(manifest, publicKey, version, target);
    if (!release || release.version === failedVersion) return;
    const active = (await readFile(path.join(installRoot, 'active.txt'), 'utf8')).trim();
    if (active !== appDirectory(version, target)) return;
    await mkdir(cache, { recursive: true });
    const file = path.join(cache, release.name);
    if (await isVerified(file, release) || await download(request, release, file)) ready = { release, file };
  }

  return {
    check() {
      if (!publicKey || !target || ready) return Promise.resolve();
      if (!pending) pending = check().finally(() => { pending = undefined; });
      return pending;
    },
    isReady: () => Boolean(ready),
    async apply() {
      if (!ready) return;
      const { release, file } = ready;
      const activeFile = path.join(installRoot, 'active.txt');
      const current = appDirectory(version, target);
      const next = appDirectory(release.version, target);
      if ((await readFile(activeFile, 'utf8')).trim() !== current) return;
      try {
        if (!await isVerified(file, release)) throw new Error('Pacote alterado depois do download.');
        await runInstaller(file);
        await access(path.join(installRoot, next, 'runtime', 'RPCC-SYS.exe'));
        const installed = JSON.parse(await readFile(path.join(installRoot, next, 'runtime', 'resources', 'app', 'package.json'), 'utf8'));
        if (installed.version !== release.version) throw new Error('O instalador não gravou a versão esperada.');
        const nextFile = path.join(installRoot, 'active.part');
        await writeFile(path.join(installRoot, 'previous.txt'), current, 'ascii');
        await writeFile(nextFile, next, 'ascii');
        await rename(nextFile, activeFile);
        await rm(file, { force: true }).catch(() => {});
      } catch (error) {
        failedVersion = release.version;
        throw error;
      } finally { ready = undefined; }
    },
  };
}

module.exports = { makeUpdater, makeUpdateRequest };
