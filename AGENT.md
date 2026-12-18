# AGENT.md: GhChain project charter and working log

This file is the single source of truth for what GhChain is, who works on it, where things live, how we work, what is verified, and what comes next. If any other document disagrees with this file, this file is right until it is updated. Every claim here is either verified (with how and when) or listed as unverified or an open decision. Nothing here is aspirational.

Last updated: 2026-12-18

## 1. What
GhChain is an Africa-first blockchain being built from scratch, intended to carry GH Gold (GHG) as its main asset. Stated goals: compliance with AfCFTA, AU member-state and ECOWAS requirements; support for trade, payments and voting over time; African identity.

Current reality: a small, tested core (`core/`) plus a React/Vite web UI. It is a prototype. It is not a network and holds no value.

## 2. Why
Founder's stated purpose: African technological sovereignty and a financial system built in Ghana and Africa, for Africans.

## 3. Who
- Founder and decision-maker: Edmund Annor Acheampong (GitHub: Berima1). Solo founder, part-time alongside a day job.
- Technical lead: Claude (AI), working through connected tools (GitHub, Google Cloud CLI, Vercel sandbox). Claude can read and write the repository, run code in a sandbox, and cannot see GitHub Actions run results (see section 6).
- Lawyers: engaged after the product is finished, by founder decision. No legal conclusions are recorded in this file.

## 4. Where
- Code: github.com/Berima1/ghchain (default branch `main`).
- Hosting today: Vercel project `ghchain` (team `yaw-annor-s-projects`), serving the web UI.
- Target hosting: Google Cloud, Firebase and Firestore (founder decision). Status: UNVERIFIED. On 2026-12-18 the Google Cloud CLI connector returned a server error on three consecutive read-only commands, so no Google Cloud state has been observed.
- CI: `.github/workflows/ci.yml` (runs on every push and pull request: install, test, build on Node 22). Founder uploads workflow-file changes himself because the GitHub connector cannot write them.

## 5. How we work (founder rules, binding)
1. No demos, simulations, fake data or placeholders in anything we ship or publish.
2. Everything is tested, verified and confirmed. No assumptions: investigate and audit.
3. Production-ready and real-time is the bar, not the aspiration.
4. No claims without evidence. Unknowns are written as unknowns.
5. Document as we go: how, where, who, what, why, roadmap. This file and the code must stay consistent; a change to one updates the other in the same pull request.
6. Lawyers are engaged after the product is finished.
7. The whitepaper is written last, from verified facts only. Earlier whitepaper drafts (written in chat, not in this repo) contained invented content and must not be circulated.
8. Changes go on a branch and a pull request, never straight to `main`. Secrets never go in the repo or in chat.

## 6. Verified state (commit a99e4cb, checked 2026-12-18)
Method: repository cloned into a Vercel Sandbox (Node v24.24.0, npm 11.21.3); `npm install`, `npm test`, `npm run build` run there.

- `npm test` (`node --test core/chain.test.js`): 10 tests, 10 pass, 0 fail.
- `npm run build` (vite 5.4.21): succeeds.
- Measured in the sandbox (2 vCPU): about 7,544 Ed25519 signature verifications per second on one core. This measures signature verification only. It is not network throughput and not a TPS figure.
- NOT verified: results of the GitHub Actions CI runs (Claude has no tool to read them), behaviour on Node 22 (CI version; sandbox used Node 24), anything in Google Cloud or Firebase.
- Implemented and covered by tests: Ed25519 signing and verification, SHA-256 hashing, signed transfers with per-account nonces, balance checks, double-spend rejection, proof-of-authority blocks with round-robin proposers, full-chain replay verification that detects tampering.
- Not implemented: networking, persistence, fork choice, validator-set changes, fees, any real-time API, wallet, post-quantum signatures.
- Not yet reviewed: `core/chain.js` lines 125 to 181 (mempool and block production), `core/crypto.js` in depth, and the UI source under `src/`.

## 7. Known defects (found by reading source at a99e4cb; fixes are roadmap items)
- D1. No chain ID in the signed transaction payload (`GHCHAIN_TX_V1|from|to|amount|nonce`). A transaction signed for one network is valid on any other network that shares the keys.
- D2. Amounts and balances are JavaScript Numbers (safe integers only, max 9,007,199,254,740,991). Any supply and decimals combination above that cannot be represented. Example: 100,000,000 tokens at 8 decimals is 1e16. Needs BigInt or equivalent before any real value exists.
- D3. The genesis block hash is derived only from the genesis time. It does not commit to the validator set, the initial balances or a chain ID, so two networks with different premines share a genesis hash.
- D4. Block timestamps are only checked to be finite and not earlier than the previous block. There is no upper bound against wall-clock time.
- D5. Blocks commit to transaction hashes but not to resulting state (no state root).
- D6. Fixed validator set with round-robin proposers: one offline proposer halts block production (acknowledged in `core/README.md`).
- D7. `package.json` depends on `crypto@1.0.1`, which npm reports as deprecated (it is a built-in Node module). Verified by the npm warning on 2026-12-18. The package is also named `anaase-portal-ui`, which does not match the repository.

## 8. Open decisions (founder)
1. Operating model: validators run only by us on Google Cloud, or by multiple independent parties. This decides whether we may truthfully call the network decentralised.
2. Key custody: users hold their own keys, or the platform holds them.
3. GH Gold economics: supply, decimals, genesis allocation. Nothing is decided; no numbers are asserted anywhere in this repository.
4. Which Google Cloud project and region host GhChain.
5. Relationship to other chain or coin projects in the same GitHub account (one effort or separate).

## 9. Roadmap (each item is done only when its exit criterion is met and evidenced)
- M0 Hygiene. Remove `crypto` dependency, correct package name, merge this file. Exit: CI green on Node 22 (screenshot or log from founder), `npm install` shows no deprecation warning for our own dependencies.
- M1 Core hardening. Fix D1 to D5 with a failing test written first for each. Canonical encoding, BigInt amounts, genesis commitment, timestamp bound, state root. Exit: all tests pass in CI and in sandbox; new tests cover each defect.
- M2 Persistence and node service. Durable storage (Firestore or other, per decision 1 and 4), crash-recovery replay, node process on Cloud Run. Exit: kill-and-restart test reproduces identical state hash; staging service reachable and health-checked.
- M3 Real-time API. Authenticated HTTP plus WebSocket or server-sent events for new blocks and transactions, rate limiting, input validation. Exit: load test with measured, recorded numbers; no number published that was not measured.
- M4 Wallet. Client-side key generation and signing, backup and recovery, per decision 2. Exit: end-to-end test from wallet to confirmed block.
- M5 Multi-validator testnet and security review. Independent validators if decision 1 says so; external security review of core and wallet. Exit: findings tracked to closure.
- M6 Legal review with lawyers (founder decision: after the product is finished).
- M7 Whitepaper, written from this file and the evidence in it.

## 10. Change log
- 2026-12-18: File created. Baseline verified (section 6). Defects D1 to D7 recorded. Previous chat-written whitepapers and code declared non-authoritative.
