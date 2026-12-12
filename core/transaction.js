// GhChain transactions: signed transfers with a per-account nonce (replay protection).
import { sha256Hex, sign, verify, isValidAddress } from './crypto.js';

export function txPayload(tx) {
  return `GHCHAIN_TX_V1|${tx.from}|${tx.to}|${tx.amount}|${tx.nonce}`;
}

// Hash that commits to the whole transaction, including the signature.
export function txHash(tx) {
  return sha256Hex(`${txPayload(tx)}|${tx.signature}`);
}

export function createTransaction({ from, to, amount, nonce }, privateKeyHex) {
  const tx = { from, to, amount, nonce };
  tx.signature = sign(privateKeyHex, txPayload(tx));
  return tx;
}

// Stateless checks only (format + signature). Balance and nonce are checked by the Ledger.
export function checkTransaction(tx) {
  if (!tx || typeof tx !== 'object') return { ok: false, reason: 'not an object' };
  if (!isValidAddress(tx.from) || !isValidAddress(tx.to)) return { ok: false, reason: 'bad address' };
  if (tx.from === tx.to) return { ok: false, reason: 'self transfer' };
  if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) return { ok: false, reason: 'bad amount' };
  if (!Number.isSafeInteger(tx.nonce) || tx.nonce < 0) return { ok: false, reason: 'bad nonce format' };
  if (!verify(tx.from, txPayload(tx), tx.signature)) return { ok: false, reason: 'bad signature' };
  return { ok: true };
}
