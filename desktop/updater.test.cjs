const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { mkdtemp, mkdir, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { Readable } = require('node:stream');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { makeUpdater } = require('./app/updater.cjs');
const { targetFor, readRelease } = require('./app/update-protocol.cjs');

const target = 'win7-x64';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const executable = Buffer.from('simulação de um instalador');
const sha256 = createHash('sha256').update(executable).digest('hex');

function manifest(options = {}) {
  const signed = Buffer.from(JSON.stringify({ schema: 1, version: '1.3.0', packages: {
    [target]: { size: executable.length, sha256 }, 'modern-x64': { size: executable.length, sha256 },
  }, ...options }));
  return { signature: sign(null, signed, privateKey).toString('base64'), manifest: signed.toString('base64') };
}

test('seleciona o pacote de cada runtime sem confundir x86, x64 e ARM64', () => {
  assert.equal(targetFor('22.3.27', 'ia32'), 'win7-x86');
  assert.equal(targetFor('22.3.27', 'x64'), 'win7-x64');
  assert.equal(targetFor('45.6.2', 'x64'), 'modern-x64');
  assert.equal(targetFor('45.6.2', 'arm64'), 'modern-arm64');
  assert.equal(targetFor('45.6.2', 'ia32'), null);
});

test('recusa manifesto modificado, destino inválido e rebaixamento', () => {
  const parse = (data, version = '1.2.0', selected = target) => readRelease(Buffer.from(JSON.stringify(data)), pem, version, selected);
  assert.equal(parse(manifest()).name, 'RPCC-SYS-Desktop-1.3.0-win7-x64.exe');
  assert.equal(parse(manifest(), '1.10.0'), null);
  assert.throws(() => parse(manifest(), '1.2.0', 'win7-x86'), /Pacote inválido/);
  const other = manifest();
  assert.throws(() => parse({ ...other, manifest: manifest({ version: '1.9.0' }).manifest }), /Assinatura/);
});

async function fixture(run, { payload = executable, failInstall = false } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'rpcc-update-'));
  const active = path.join(root, 'active.txt');
  const cache = path.join(root, 'updates');
  const endpoints = [];
  let runs = 0;
  await writeFile(active, 'app-1.2.0-win7-x64');
  const updater = makeUpdater({
    version: '1.2.0', target, publicKey: pem, installRoot: root, cache,
    request: async (endpoint, handle) => {
      endpoints.push(endpoint);
      return handle(Readable.from([endpoint.endsWith('/manifest') ? Buffer.from(JSON.stringify(manifest())) : payload]));
    },
    runInstaller: async (file) => {
      runs++;
      assert.equal(path.basename(file), 'RPCC-SYS-Desktop-1.3.0-win7-x64.exe');
      assert.equal(await readFile(active, 'utf8'), 'app-1.2.0-win7-x64');
      if (failInstall) throw new Error('falha de instalação');
      const versionRoot = path.join(root, 'app-1.3.0-win7-x64', 'runtime');
      const app = path.join(versionRoot, 'resources', 'app');
      await mkdir(app, { recursive: true });
      await writeFile(path.join(app, 'package.json'), '{"version":"1.3.0"}');
      await writeFile(path.join(versionRoot, 'RPCC-SYS.exe'), 'simulação');
    },
  });
  try { await run({ updater, root, cache, active, endpoints, runs: () => runs }); }
  finally { await rm(root, { recursive: true, force: true }); }
}

test('baixa o destino correto, não executa em segundo plano e troca a versão só após instalar', () => fixture(async ({ updater, root, cache, active, endpoints, runs }) => {
  await Promise.all([updater.check(), updater.check()]);
  assert.deepEqual(endpoints, ['/api/desktop/update/manifest', '/api/desktop/update/packages/RPCC-SYS-Desktop-1.3.0-win7-x64.exe']);
  assert.equal(runs(), 0);
  assert.equal(updater.isReady(), true);
  await updater.apply();
  assert.equal(await readFile(active, 'utf8'), 'app-1.3.0-win7-x64');
  assert.equal(await readFile(path.join(root, 'previous.txt'), 'utf8'), 'app-1.2.0-win7-x64');
  assert.deepEqual(await readdir(cache), []);
}));

test('recusa um download adulterado e limpa o arquivo incompleto', () => fixture(async ({ updater, cache, runs }) => {
  await assert.rejects(updater.check(), /Integridade/);
  assert.deepEqual(await readdir(cache), []);
  assert.equal(updater.isReady(), false);
  assert.equal(runs(), 0);
}, { payload: Buffer.alloc(executable.length) }));

test('confere o hash novamente antes de executar o instalador', () => fixture(async ({ updater, cache, active, runs }) => {
  await updater.check();
  await writeFile(path.join(cache, 'RPCC-SYS-Desktop-1.3.0-win7-x64.exe'), Buffer.alloc(executable.length));
  await assert.rejects(updater.apply(), /alterado/);
  assert.equal(await readFile(active, 'utf8'), 'app-1.2.0-win7-x64');
  assert.equal(runs(), 0);
}));

test('mantém a versão anterior se o instalador falhar', () => fixture(async ({ updater, active, runs }) => {
  await updater.check();
  await assert.rejects(updater.apply(), /falha de instalação/);
  assert.equal(await readFile(active, 'utf8'), 'app-1.2.0-win7-x64');
  assert.equal(runs(), 1);
  await updater.check();
  assert.equal(updater.isReady(), false);
}, { failInstall: true }));
