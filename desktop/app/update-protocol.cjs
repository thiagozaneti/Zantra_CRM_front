const { verify, createPublicKey } = require('node:crypto');

const targets = ['win7-x86', 'win7-x64', 'modern-x64', 'modern-arm64'];
const maxManifestBytes = 16 * 1024;
const maxPackageBytes = 350 * 1024 * 1024;
const versionPattern = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;

function targetFor(electronVersion, arch) {
  if (electronVersion.startsWith('22.')) {
    if (arch === 'ia32') return 'win7-x86';
    if (arch === 'x64') return 'win7-x64';
  } else {
    if (arch === 'x64') return 'modern-x64';
    if (arch === 'arm64') return 'modern-arm64';
  }
  return null;
}

function isNewer(candidate, installed) {
  if (!versionPattern.test(candidate) || !versionPattern.test(installed)) return false;
  const next = candidate.split('.').map(Number);
  const current = installed.split('.').map(Number);
  for (const index of [0, 1, 2]) {
    if (next[index] !== current[index]) return next[index] > current[index];
  }
  return false;
}

const packageName = (version, target) => `RPCC-SYS-Desktop-${version}-${target}.exe`;
const appDirectory = (version, target) => `app-${version}-${target}`;

function readRelease(envelopeBytes, publicKey, installed, target) {
  if (envelopeBytes.length > maxManifestBytes || !targets.includes(target)) throw new Error('Manifesto inválido.');
  const envelope = JSON.parse(envelopeBytes.toString('utf8'));
  if (typeof envelope.manifest !== 'string' || typeof envelope.signature !== 'string') throw new Error('Manifesto inválido.');
  const manifest = Buffer.from(envelope.manifest, 'base64');
  const signature = Buffer.from(envelope.signature, 'base64');
  const key = createPublicKey(publicKey);
  if (key.asymmetricKeyType !== 'ed25519' || signature.length !== 64 || !verify(null, manifest, key, signature)) {
    throw new Error('Assinatura da atualização inválida.');
  }
  const data = JSON.parse(manifest.toString('utf8'));
  if (data.schema !== 1 || !versionPattern.test(data.version) || !data.packages) throw new Error('Versão inválida.');
  const info = data.packages[target];
  if (!info || !Number.isSafeInteger(info.size) || info.size < 1 || info.size > maxPackageBytes ||
      typeof info.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(info.sha256)) throw new Error('Pacote inválido para esta estação.');
  if (!isNewer(data.version, installed)) return null;
  return { version: data.version, size: info.size, sha256: info.sha256, name: packageName(data.version, target) };
}

module.exports = { targets, targetFor, isNewer, versionPattern, packageName, appDirectory, readRelease, maxManifestBytes, maxPackageBytes };
