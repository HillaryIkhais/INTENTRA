# INTENTRA-BNB — Evidence Package

Submission deadline: **December 9, 9:00am WAT (Binance Agent ID)**.

Awards targeted: **Application Innovation Award** ($10,000) and **Ecosystem Pioneer Award** ($10,000). The **Innovation Award** additionally requires 30+ distinct Agent ID-holder addresses to interact with the submitted contract — that threshold is **not met** (0/30) and is not claimed anywhere.

## Captured artifacts

| Artifact | What it shows | Status |
| --- | --- | --- |
| `demo/intentra-acceptance-demo.mp4` (1:55) | Real UI, real signed transactions on a local EVM: grant → delegate → awaiting acceptance → spend-before-accept refused → accept → deeper delegation → double-commitment refused at two levels → legitimate transfer with tx hash → root revoked → post-revocation spend refused | Captured, 13/13 assertions passed |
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
- [x] Mainnet deployment transaction visible + successful on BscScan; contract source verified. See §4.
- [ ] **Real Agent ID-holder transactions on the mainnet contract — not done.** The recorded acceptance run above is local Hardhat only.

## 2. Recursive authority visualization

- [x] Vault budget, available authority, allocated and spent displayed
- [x] Delegation tree rendered owner → agent → sub-agent, with per-node envelope bars
- [x] Budget accounting read back from the chain with `eth_call`
- [x] Agent ID ownership shown per node (local stand-in on the demo chain)

## 3. Agent ID integration

- [x] Root authority creation restricted to Agent ID holders (`balanceOf` check)
- [x] Child Agent ID required for both delegation and acceptance
- [x] Identity re-checked at grant, delegate, accept and execute
- [ ] 30+ distinct Agent ID holders perform the team vault workflow — **0/30**. Blocked on real holder participation; contract itself is deployed + verified.

## 4. Onchain deployment

- [x] **Contract deployed to BNB Smart Chain mainnet (chain ID 56).**
- [x] **Source verified on BscScan + Sourcify.**
- [x] Deployment script + verification tooling present (`scripts/deploy.js`, `scripts/verify-existing.js`, `hardhat.config.js`).
- [x] Public GitHub repo; separate `audit/intentra-preflight` branch used.
- [x] `onboard.html` `CONFIG.contractAddress` set to verified contract.

### Confirmed mainnet deployment

```text
Contract address       : 0xfFb5509249492b08E64EE71971B6ceEe17DFeafE
BscScan URL            : https://bscscan.com/address/0xfFb5509249492b08E64EE71971B6ceEe17DFeafE#code
Deployment transaction : 0x143e8f85690ddf55d94b0f68e3449dbd659cda3614f3e1996d9565662e65d5cd
Deployment tx URL      : https://bscscan.com/tx/0x143e8f85690ddf55d94b0f68e3449dbd659cda3614f3e1996d9565662e65d5cd
Receipt status         : 1 / success
Chain ID               : 56
Block number           : 138281772
Block timestamp        : 2026-12-09T05:21:40.000Z
Deployer / owner       : 0x3bc5b3E07917DB69aa76e38f734Ab42B55dD45F6
Recipient              : null (contract creation)
Value                  : 0 wei
Contract-creation bytecode + constructor confirmed
Constructor argument   : 0x60b9262456de011f7d15a54cdd8c48baaa8b022f
agentIdNFT() read      : 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F (same address; checksummed)
owner() read           : 0x3bc5b3E07917DB69aa76e38f734Ab42B55dD45F6
Deployed bytecode      : present
Bytecode at address    : confirmed
```

### Verified compilation + verification

```text
Solidity               : 0.8.20
Solidity long version  : 0.8.20+commit.a1b79de6
Contract               : contracts/IntentraAuthority.sol:IntentraAuthority
EVM version            : paris
Optimizer              : enabled
Optimizer runs         : 50
viaIR                  : true
Contract source        : MIT, open-source
BscScan                : checkverifystatus = Pass - Verified
BscScan getabi         : valid ABI returned
BscScan getsourcecode  : verified source returned
BscScan compiler       : v0.8.20+commit.a1b79de6
BscScan optimizer runs : 50
BscScan EVM            : paris
Sourcify match         : exact_match
Sourcify creationMatch : exact_match
Sourcify runtimeMatch  : exact_match
Sourcify URL           : https://repo.sourcify.dev/56/0xfFb5509249492b08E64EE71971B6ceEe17DFeafE
Sourcify verificationId: 8e68498c-1132-4c12-bd2a-97fc9c9b9dfb
```

### Gas accounting (actual receipt)

```text
Gas limit              : 4,392,442
Gas used               : 4,356,698
gasPriceWei            : 50,000,000   (0.05 gwei)
Actual gas paid wei    : 217,834,900,000,000
Actual gas paid BNB    : 0.0002178349
Contract value wei     : 0
Contract value BNB     : 0
Gas sponsorship        : none; contract owner paid gas directly
```
### Deployment conditions

- Original failed `ContractFactory.deploy` attempt was rejected insufficient funds; **no transaction was created by it.**
- Successful deployment used a **legacy type-0** contract-creation transaction, `to` omitted, `value=0`, actual `eth_estimateGas`, current `gasPrice`, no reduced `gasLimit`, `nonce`, `chainId=56`, actual compiled bytecode + constructor.
- Deployment succeeded only after `balanceWei >= gasLimit × actualGasPrice + value`.
- **Contract source was not changed.** Actual deployment optimizer is **`runs=50`, not 200**. Clean tests **39/39** + build + `npm ci`.
- Failed BscScan legacy `api.bscscan.com` and BscScan HTML checks were not treated as success. Source verification was independently confirmed through BscScan API `checkverifystatus`, `getabi`, `getsourcecode`, Sourcify API v2, and `getCode`. BscScan web page itself was Cloudflare-blocked from automated fetch; no false screenshot claim. `onboard.html` was rendered in a fresh session with live chain + bytecode + `owner`, `getVault`, address + Agent ID wiring; actual current vault output is zero.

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

1. Contract deployment + BscScan + Sourcify verification **done**; repository updates are on `audit/intentra-preflight`.
2. Zero real Agent ID holders have interacted with `0xfFb5509249492b08E64EE71971B6ceEe17DFeafE`; 0/30 Innovation threshold; no Ecosystem Pioneer activity claimed yet.
3. The recorded demo chain is local, and the UI says so; local transactions are not presented as BNB mainnet activity.
4. No genuine mainnet grant → delegate → accept → legit execute → rejected overspend / parent spend → revoke workflow yet.
