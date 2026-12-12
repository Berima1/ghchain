// GhChain core crypto: Ed25519 signatures + SHA-256 via Node's built-in crypto.
// Addresses are the raw 32-byte Ed25519 public key as 64 hex characters.
import crypto from 'node:crypto';

const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const ADDRESS_RE = /^[0-9a-f]{64}$/;
const SIGNATURE_RE = /^[0-9a-f]{128}$/;

export function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  return {
    address: spki.subarray(spki.length - 32).toString('hex'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('hex'),
  };
}

export function isValidAddress(address) {
  return typeof address === 'string' && ADDRESS_RE.test(address);
}

export function sign(privateKeyHex, message) {
  const key = crypto.createPrivateKey({
    key: Buffer.from(privateKeyHex, 'hex'),
    format: 'der',
    type: 'pkcs8',
  });
  return crypto.sign(null, Buffer.from(message), key).toString('hex');
}

export function verify(address, message, signatureHex) {
  try {
    if (!isValidAddress(address)) return false;
    if (typeof signatureHex !== 'string' || !SIGNATURE_RE.test(signatureHex)) return false;
    const key = crypto.createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(address, 'hex')]),
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(null, Buffer.from(message), key, Buffer.from(signatureHex, 'hex'));
  } catch {
    return false;
  }
}
