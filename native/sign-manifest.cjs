// Sign or verify a KRbrowser update manifest using ECDSA P-256 (SHA-256).
// Canonical payload: "KRUPDATE1\n<version>\n<SHA256_UPPER>\n<url>"
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function canonical(m) {
  return `KRUPDATE1\n${m.version}\n${String(m.sha256).toUpperCase()}\n${m.url}`;
}

function signManifest(manifest, privPem) {
  const payload = Buffer.from(canonical(manifest), 'utf8');
  const sig = crypto.sign('sha256', payload, privPem);
  return {
    ...manifest,
    sha256: String(manifest.sha256).toUpperCase(),
    sigAlg: 'ECDSA-P256-SHA256',
    signature: sig.toString('base64')
  };
}

function verifyManifest(manifest, pubPem) {
  if (!manifest || typeof manifest.signature !== 'string' || !manifest.signature) return false;
  const payload = Buffer.from(canonical(manifest), 'utf8');
  return crypto.verify('sha256', payload, pubPem, Buffer.from(manifest.signature, 'base64'));
}

if (require.main === module) {
  const [cmd, file, keyFile] = process.argv.slice(2);
  if (cmd === 'keygen') {
    const dir = path.resolve(__dirname, '../work/keys');
    fs.mkdirSync(dir, { recursive: true });
    const privPath = path.join(dir, 'kr-update-private.pem');
    const pubPath = path.resolve(__dirname, 'updater_pubkey.pem');
    if (!fs.existsSync(privPath)) {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
        namedCurve: 'prime256v1',
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });
      fs.writeFileSync(privPath, privateKey, { mode: 0o600 });
      fs.writeFileSync(pubPath, publicKey);
    } else if (!fs.existsSync(pubPath)) {
      const pub = crypto.createPublicKey(fs.readFileSync(privPath, 'utf8')).export({ type: 'spki', format: 'pem' });
      fs.writeFileSync(pubPath, pub);
    }
    const pubDer = crypto.createPublicKey(fs.readFileSync(pubPath, 'utf8')).export({ type: 'spki', format: 'der' });
    const bytes = [...pubDer].map(b => '0x' + b.toString(16).padStart(2, '0')).join(', ');
    fs.writeFileSync(
      path.resolve(__dirname, 'updater_pubkey.h'),
      `// Auto-generated KRbrowser update verification public key (ECDSA P-256 SPKI DER).\n` +
      `static constexpr uint8_t kKrUpdatePubKeyDer[] = {${bytes}};\n`
    );
    console.log('KR update ECDSA P-256 key ready. SPKI DER bytes:', pubDer.length);
  } else if (cmd === 'sign' && file) {
    const priv = fs.readFileSync(keyFile || path.resolve(__dirname, '../work/keys/kr-update-private.pem'), 'utf8');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const signed = signManifest(data, priv);
    fs.writeFileSync(file, JSON.stringify(signed, null, 2) + '\n');
    console.log('Signed manifest:', file);
  } else if (cmd === 'verify' && file) {
    const pub = fs.readFileSync(keyFile || path.resolve(__dirname, 'updater_pubkey.pem'), 'utf8');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ok = verifyManifest(data, pub);
    console.log('Signature valid:', ok);
    if (!ok) process.exit(1);
  } else {
    console.error('Usage: node sign-manifest.cjs <keygen|sign|verify> [manifest.json] [key.pem]');
    process.exit(2);
  }
}

module.exports = { canonical, signManifest, verifyManifest };
