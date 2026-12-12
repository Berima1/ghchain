// GhChain core: ledger + proof-of-authority chain with round-robin signed blocks.
// This is a small, testable foundation. It is NOT a production network:
// there is no P2P layer, no persistence, and no fork choice yet.
import { sha256Hex, sign, verify } from './crypto.js';
import { checkTransaction, txHash } from './transaction.js';

export class Ledger {
  constructor(balances = {}) {
    this.balances = new Map(Object.entries(balances));
    this.nonces = new Map();
  }

  clone() {
    const copy = new Ledger();
    copy.balances = new Map(this.balances);
    copy.nonces = new Map(this.nonces);
    return copy;
  }

  balanceOf(address) {
    return this.balances.get(address) ?? 0;
  }

  nonceOf(address) {
    return this.nonces.get(address) ?? 0;
  }

  totalSupply() {
    let sum = 0;
    for (const v of this.balances.values()) sum += v;
    return sum;
  }

  // Validates a transaction against current state and applies it if valid.
  checkAndApply(tx) {
    const stateless = checkTransaction(tx);
    if (!stateless.ok) return stateless;
    if (tx.nonce !== this.nonceOf(tx.from)) return { ok: false, reason: 'bad nonce' };
    if (this.balanceOf(tx.from) < tx.amount) return { ok: false, reason: 'insufficient balance' };
    const received = this.balanceOf(tx.to) + tx.amount;
    if (!Number.isSafeInteger(received)) return { ok: false, reason: 'balance overflow' };
    this.balances.set(tx.from, this.balanceOf(tx.from) - tx.amount);
    this.balances.set(tx.to, received);
    this.nonces.set(tx.from, tx.nonce + 1);
    return { ok: true };
  }
}

export function blockPayload(block) {
  const txs = block.txs.map(txHash).join(',');
  return `GHCHAIN_BLOCK_V1|${block.height}|${block.prevHash}|${block.timestamp}|${block.proposer}|${txs}`;
}

export function blockHash(block) {
  return sha256Hex(blockPayload(block));
}

function makeGenesis(genesisTime) {
  const genesis = {
    height: 0,
    prevHash: '0'.repeat(64),
    timestamp: genesisTime,
    proposer: 'genesis',
    txs: [],
    signature: '',
  };
  genesis.hash = blockHash(genesis);
  return genesis;
}

function expectedProposer(validators, height) {
  return validators[height % validators.length];
}

// Pure block validation. Returns { ok, reason } or { ok: true, ledger } with the new state.
export function validateBlock({ validators, block, prev, ledger }) {
  if (!block || typeof block !== 'object' || !Array.isArray(block.txs)) {
    return { ok: false, reason: 'malformed block' };
  }
  if (block.height !== prev.height + 1) return { ok: false, reason: 'bad height' };
  if (block.prevHash !== prev.hash) return { ok: false, reason: 'bad prevHash' };
  if (!Number.isFinite(block.timestamp) || block.timestamp < prev.timestamp) {
    return { ok: false, reason: 'bad timestamp' };
  }
  if (block.proposer !== expectedProposer(validators, block.height)) {
    return { ok: false, reason: 'wrong proposer' };
  }
  if (block.hash !== blockHash(block)) return { ok: false, reason: 'bad hash' };
  if (!verify(block.proposer, block.hash, block.signature)) {
    return { ok: false, reason: 'bad block signature' };
  }
  const next = ledger.clone();
  for (const tx of block.txs) {
    const result = next.checkAndApply(tx);
    if (!result.ok) return { ok: false, reason: `invalid tx: ${result.reason}` };
  }
  return { ok: true, ledger: next };
}

export class Chain {
  constructor({ validators, genesisBalances = {}, genesisTime = 0 }) {
    if (!Array.isArray(validators) || validators.length === 0) {
      throw new Error('at least one validator is required');
    }
    this.validators = [...validators];
    this.genesisBalances = { ...genesisBalances };
    this.genesisTime = genesisTime;
    this.blocks = [makeGenesis(genesisTime)];
    this.ledger = new Ledger(this.genesisBalances);
    this.mempool = [];
  }

  get height() {
    return this.blocks.length - 1;
  }

  get tip() {
    return this.blocks[this.blocks.length - 1];
  }

  addToMempool(tx) {
    const projected = this.ledger.clone();
    for (const queued of this.mempool) projected.checkAndApply(queued);
    const result = projected.checkAndApply(tx);
    if (result.ok) this.mempool.push(tx);
    return result;
  }

  acceptBlock(block) {
    const result = validateBlock({
      validators: this.validators,
      block,
      prev: this.tip,
      ledger: this.ledger,
    });
    if (!result.ok) return result;
    this.blocks.push(block);
    this.ledger = result.ledger;
    const included = new Set(block.txs.map(txHash));
    const remaining = this.mempool.filter((tx) => !included.has(txHash(tx)));
    const projected = this.ledger.clone();
    this.mempool = remaining.filter((tx) => projected.checkAndApply(tx).ok);
    return { ok: true };
  }

  produceBlock(validatorAddress, validatorPrivateKey, timestamp = Date.now()) {
    const height = this.height + 1;
    if (expectedProposer(this.validators, height) !== validatorAddress) {
      throw new Error('not this validator\'s turn');
    }
    const state = this.ledger.clone();
    const txs = this.mempool.filter((tx) => state.checkAndApply(tx).ok);
    const block = {
      height,
      prevHash: this.tip.hash,
      timestamp: Math.max(timestamp, this.tip.timestamp),
      proposer: validatorAddress,
      txs,
    };
    block.hash = blockHash(block);
    block.signature = sign(validatorPrivateKey, block.hash);
    const result = this.acceptBlock(block);
    if (!result.ok) throw new Error(`produced invalid block: ${result.reason}`);
    return block;
  }

  // Replays an entire list of blocks from genesis. Use to verify a chain received from elsewhere.
  static verify({ validators, genesisBalances = {}, genesisTime = 0, blocks }) {
    const genesis = makeGenesis(genesisTime);
    if (!blocks || blocks.length === 0 || blocks[0].hash !== genesis.hash) {
      return { ok: false, reason: 'genesis mismatch' };
    }
    let ledger = new Ledger(genesisBalances);
    for (let i = 1; i < blocks.length; i++) {
      const result = validateBlock({ validators, block: blocks[i], prev: blocks[i - 1], ledger });
      if (!result.ok) return { ok: false, reason: `block ${i}: ${result.reason}` };
      ledger = result.ledger;
    }
    return { ok: true, ledger };
  }
}
