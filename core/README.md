# GhChain core (prototype)

A small, tested foundation. Everything listed under "Implemented" has a passing test in `core/chain.test.js`.

## Implemented
- Ed25519 signatures (Node built-in crypto) and SHA-256 hashing
- Signed transfers with per-account nonces (replay protection)
- Balance checks and double-spend rejection
- Proof-of-authority blocks: fixed validator set, round-robin proposer, signed blocks
- Full-chain replay verification that detects tampering

## Not implemented yet
- P2P networking, persistence, fork choice, validator set changes
- Solar-based incentives, Ubuntu reputation, government APIs
- Post-quantum signatures (plan: NIST ML-DSA once Node/OpenSSL support is stable)

Run the tests: `npm test`
