const { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } = require('node:crypto');
const { createReadStream, readFileSync } = require('node:fs');
const { stat, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const { targets, versionPattern, packageName, readRelease, maxPackageBytes } = require('./app/update-protocol.cjs');

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function main([command, directory, version, publicPath]) {
  if (command === 'keypair') {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    process.stdout.write(JSON.stringify({
      publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
      privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    }));
    return;
  }
  if (command !== 'manifest' || !versionPattern.test(version)) throw new Error('Argumentos de release inválidos.');
  const key = createPrivateKey(readFileSync(0, 'utf8').trim());
  const expectedKey = createPublicKey(readFileSync(publicPath)).export({ type: 'spki', format: 'pem' });
  if (key.asymmetricKeyType !== 'ed25519' || createPublicKey(key).export({ type: 'spki', format: 'pem' }) !== expectedKey) {
    throw new Error('A chave usada para assinar não corresponde ao Desktop.');
  }

  const packages = {};
  for (const target of targets) {
    const file = path.join(directory, 'updates', packageName(version, target));
    const info = await stat(file);
    if (!info.isFile() || !info.size || info.size > maxPackageBytes) throw new Error('Tamanho do pacote inválido.');
    packages[target] = { size: info.size, sha256: await sha256(file) };
  }
  const manifest = Buffer.from(JSON.stringify({ schema: 1, version, packages }));
  const envelope = Buffer.from(JSON.stringify({
    manifest: manifest.toString('base64'), signature: sign(null, manifest, key).toString('base64'),
  }));
  for (const target of targets) if (!readRelease(envelope, expectedKey, '0.0.0', target)) throw new Error('Release inválida.');
  const output = path.join(directory, 'update-manifest.json');
  await writeFile(`${output}.part`, envelope, { flag: 'wx' });
  await rename(`${output}.part`, output);
  console.log(`Manifesto Ed25519 verificado para os ${targets.length} pacotes da versão ${version}.`);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
