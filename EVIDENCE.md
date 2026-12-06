# INTENTRA-BNB — Evidence Package

Submission deadline: **December 9, 9:00am WAT (Binance Agent ID)**.

Awards targeted: **Application Innovation Award** ($10,000) and **Ecosystem Pioneer Award** ($10,000). The **Innovation Award** additionally requires 30+ distinct Agent ID-holder addresses to interact with the submitted contract — that threshold is **not met** (0/30) and is not claimed anywhere.

## Captured artifacts

| Artifact | What it shows | Status |
| --- | --- | --- |
| `demo/intentra-acceptance-demo.mp4` (1:48) | Real UI, real signed transactions on a local EVM: grant → delegate → awaiting acceptance → spend-before-accept refused → accept → deeper delegation → double-commitment refused at two levels → legitimate transfer with tx hash → root revoked → post-revocation spend refused | Captured, 13/13 assertions passed |
| `demo/intentra-acceptance-demo-verify.png` | Contact sheet of the recorded take | Captured |
| `demo/intentra-demo.json` | Re-runnable demo script | Passing |
| `demo/agentid-census.json` | Census of Agent ID holders on BSC (175 distinct holders found) | Recorded — a lower bound, not a participation list |
| `test/IntentraAuthority.test.js` | 39 Hardhat tests | Passing |

## 1. Double-commitment demonstration

- [x] Owner grants root authority (0.6 BNB-equivalent on the local chain)
- [x] Agent A delegates to Agent B
- [x] Child must explicitly accept — capability is **AWAITING ACCEPTANCE** until then
- [x] Spend before acceptance is rejected by the contract (lineage walk)
- [x] Agent A attempts to spend 0.25 while 0.40 is reserved for B → **REVERTED**
- [x] Agent B attempts to spend 0.25 while 0.20 is reserved for C → **REVERTED**
- [x] Owner revokes the root → descendants unusable
- [x] Post-revocation spend is rejected
- [ ] Transactions visible on BscScan — **not done.** The recorded run is on a local Hardhat node; no mainnet deployment exists yet.

## 2. Recursive authority visualization

- [x] Vault budget, available authority, allocated and spent displayed
- [x] Delegation tree rendered owner → agent → sub-agent, with per-node envelope bars
- [x] Budget accounting read back from the chain with `eth_call`
- [x] Agent ID ownership shown per node (local stand-in on the demo chain)

## 3. Agent ID integration

- [x] Root authority creation restricted to Agent ID holders (`balanceOf` check)
- [x] Child Agent ID required for both delegation and acceptance
- [x] Identity re-checked at grant, delegate, accept and execute
- [ ] 30+ distinct Agent ID holders perform the team vault workflow — **0/30**. Blocked on distribution and on a mainnet deployment.

## 4. Onchain deployment

- [ ] Contract deployed to BNB Chain — **not done.** No funded deployer key in this environment.
- [ ] Source verified on BscScan — depends on deployment
- [x] Deployment script and network config present (`scripts/deploy.js`, `hardhat.config.js`)
- [x] Public GitHub repo

## Invariants enforced by the contract

- `spent + allocated <= maxAuthority` at every node of the tree
- delegation cannot exceed the parent's free headroom
- a child capability is unusable until it explicitly accepts
- revocation invalidates the entire subtree, and a revoked ancestor is found at execution time
- identity (Agent ID ownership) is re-checked at every execution boundary

## Code files for evidence

- `contracts/IntentraAuthority.sol` — recursive attenuation, budget reservation, transitive revocation
- `test/IntentraAuthority.test.js` — 39 Hardhat tests
- `agent-team-vault.html` — Agent Team Vault UI ("Treasury Envelope")
- `onboard.html` — Agent ID holder onboarding
- `scripts/demo-server.js` — local Hardhat + action API harness
- `scripts/deploy.js` — BSC deployment script

## Tests

`npx hardhat test` — 39 passing.

## Visual/functional QC performed

- Desktop (1600×900) and mobile (390×844) screenshots captured from the running demo.
- Programmatic layout QC: no failed requests, no page-level horizontal overflow on either viewport.
- Demo script rehearsed before recording; assertions gate the recorded take.
- No human eye-pass review has been performed.

## Honest gaps

1. No BNB mainnet deployment and no BscScan verification.
2. Zero real Agent ID holders have interacted with the contract.
3. The demo chain is local, and the UI says so on every screen.
