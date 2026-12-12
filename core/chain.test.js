import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, sign, verify } from './crypto.js';
import { createTransaction, checkTransaction } from './transaction.js';
import { Chain } from './chain.js';

function setup() {
  const validators = [generateKeyPair(), generateKeyPair(), generateKeyPair()];
  const alice = generateKeyPair();
  const bob = generateKeyPair();
  const chain = new Chain({
    validators: validators.map((v) => v.address),
    genesisBalances: { [alice.address]: 1000 },
  });
  const leader = (height) => validators[height % validators.length];
  return { validators, alice, bob, chain, leader };
}

function pay(from, to, amount, nonce) {
  return createTransaction({ from: from.address, to: to.address, amount, nonce }, from.privateKey);
}

test('signature round trip works and tampering is detected', () => {
  const kp = generateKeyPair();
  const sig = sign(kp.privateKey, 'hello');
  assert.equal(verify(kp.address, 'hello', sig), true);
  assert.equal(verify(kp.address, 'hellp', sig), false);
  assert.equal(verify(generateKeyPair().address, 'hello', sig), false);
  assert.equal(verify(kp.address, 'hello', 'zz'), false);
});

test('transaction with tampered amount is rejected', () => {
  const { alice, bob } = setup();
  const tx = pay(alice, bob, 10, 0);
  assert.equal(checkTransaction(tx).ok, true);
  assert.equal(checkTransaction({ ...tx, amount: 999 }).reason, 'bad signature');
});

test('rejects non-positive, fractional and self transfers', () => {
  const { alice, bob } = setup();
  assert.equal(checkTransaction(pay(alice, bob, 0, 0)).ok, false);
  assert.equal(checkTransaction(pay(alice, bob, 1.5, 0)).ok, false);
  assert.equal(checkTransaction(pay(alice, alice, 5, 0)).ok, false);
});

test('valid transfer moves funds and conserves total supply', () => {
  const { validators, alice, bob, chain, leader } = setup();
  assert.equal(chain.addToMempool(pay(alice, bob, 300, 0)).ok, true);
  chain.produceBlock(leader(1).address, leader(1).privateKey);
  assert.equal(chain.ledger.balanceOf(alice.address), 700);
  assert.equal(chain.ledger.balanceOf(bob.address), 300);
  assert.equal(chain.ledger.totalSupply(), 1000);
  assert.equal(chain.height, 1);
  assert.equal(validators.length, 3);
});

test('double spend: second tx exceeding balance is rejected', () => {
  const { alice, bob, chain } = setup();
  assert.equal(chain.addToMempool(pay(alice, bob, 800, 0)).ok, true);
  const second = chain.addToMempool(pay(alice, bob, 800, 1));
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'insufficient balance');
});

test('replay: reusing a nonce is rejected', () => {
  const { alice, bob, chain, leader } = setup();
  const tx = pay(alice, bob, 100, 0);
  assert.equal(chain.addToMempool(tx).ok, true);
  chain.produceBlock(leader(1).address, leader(1).privateKey);
  const replay = chain.addToMempool(tx);
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, 'bad nonce');
});

test('block produced out of turn is refused', () => {
  const { chain, validators } = setup();
  const wrong = validators[0];
  assert.throws(() => chain.produceBlock(wrong.address, wrong.privateKey), /not this validator/);
});

test('block signed by the wrong validator is rejected', () => {
  const { chain, validators, leader } = setup();
  chain.produceBlock(leader(1).address, leader(1).privateKey);
  const forged = JSON.parse(JSON.stringify(chain.blocks[1]));
  forged.height = 2;
  forged.prevHash = chain.tip.hash;
  forged.proposer = leader(2).address;
  forged.signature = sign(validators[0].privateKey, 'whatever');
  assert.notEqual(chain.acceptBlock(forged).ok, true);
});

test('tampering with history is detected by full replay', () => {
  const { validators, alice, bob, chain, leader } = setup();
  chain.addToMempool(pay(alice, bob, 100, 0));
  chain.produceBlock(leader(1).address, leader(1).privateKey);
  chain.addToMempool(pay(alice, bob, 50, 1));
  chain.produceBlock(leader(2).address, leader(2).privateKey);
  const config = {
    validators: validators.map((v) => v.address),
    genesisBalances: { [alice.address]: 1000 },
  };
  assert.equal(Chain.verify({ ...config, blocks: chain.blocks }).ok, true);
  const tampered = JSON.parse(JSON.stringify(chain.blocks));
  tampered[1].txs[0].amount = 900;
  assert.equal(Chain.verify({ ...config, blocks: tampered }).ok, false);
});

test('measured throughput (single core, signatures verified) is reported', () => {
  const { alice, bob } = setup();
  const count = 2000;
  const txs = [];
  for (let i = 0; i < count; i++) txs.push(pay(alice, bob, 1, i));
  const start = process.hrtime.bigint();
  for (const tx of txs) assert.equal(checkTransaction(tx).ok, true);
  const seconds = Number(process.hrtime.bigint() - start) / 1e9;
  const rate = Math.round(count / seconds);
  console.log(`MEASURED: ${rate} signature verifications per second (single core)`);
  assert.ok(rate > 0);
});
