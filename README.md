# INTENTRA — BNB Chain Agent ID Subcontracting Treasury

**An agent can propose. It cannot authorize.**

INTENTRA is a recursive non-escalating authority contract for AI agent teams on BNB Chain.
Agent ID holders create root capabilities, delegate bounded budgets to other Agent ID holders,
and each child must explicitly accept before the mandate becomes active. The contract enforces
the invariant `spent + allocated <= maxAuthority` at every node of the delegation tree —
preventing double-commitment where a parent appears to have budget but has already reserved it for children.

Built for the **Binance Agent ID Hackathon** (Application Innovation Award track).

## Core Differentiator

AgentMandate gives an agent a spending mandate. INTENTRA lets an accountable agent **hire other agents**,
who can **hire further agents**, with the entire financial commitment tree enforced on-chain.

## Contract

`contracts/IntentraAuthority.sol` — Solidity on BNB Chain with Agent ID (ERC-721) integration.

### BNB Smart Chain mainnet — deployed + source-verified

- **Contract address:** `0xfFb5509249492b08E64EE71971B6ceEe17DFeafE`
- **BscScan:** [contract + verified source](https://bscscan.com/address/0xfFb5509249492b08E64EE71971B6ceEe17DFeafE#code)
- **Deployment transaction:** `0x143e8f85690ddf55d94b0f68e3449dbd659cda3614f3e1996d9565662e65d5cd`
- **Transaction:** [BscScan deployment](https://bscscan.com/tx/0x143e8f85690ddf55d94b0f68e3449dbd659cda3614f3e1996d9565662e65d5cd)
- **Chain ID:** `56`
- **Contract owner / deployer:** `0x3bc5b3E07917DB69aa76e38f734Ab42B55dD45F6`
- **Official constructor argument (`agentIdNFT`):** `0x60b9262456de011f7d15a54cdd8c48baaa8b022f`
- **Source verification:** BscScan `checkverifystatus` = **Pass - Verified**; `getabi` + `getsourcecode` return verified source; Sourcify **exact_match** (creation + runtime). [Sourcify](https://repo.sourcify.dev/56/0xfFb5509249492b08E64EE71971B6ceEe17DFeafE)
- **Compiler:** Solidity `0.8.20+commit.a1b79de6`, `evmVersion=paris`, optimizer **enabled, 50 runs**, `viaIR=true`.
- **Transaction value:** `0`; **gas spent:** `0.0002178349 BNB`; no separate value transfer. Gas was paid by contract owner, not sponsored.
- **Onboarding UI:** [`onboard.html`](onboard.html), `CONFIG.contractAddress` set to this address.

No real Agent ID-holder workflow, Pioneer on-chain activity, or Innovation **30+ holder** activity is claimed beyond the verified contract deployment.

- **Agent ID enforcement**: `grantRoot`, `delegate`, `executeTransfer`, `acceptDelegation` all verify
  `IERC721(agentIdNFT).balanceOf(agent) > 0` against the official Agent ID contract
  (`0x60b9262456de011f7d15a54cdd8c48baaa8b022f` on BNB mainnet).
- **Accept-delegation workflow**: delegations are pending until the child agent accepts on-chain.
  Unaccepted capabilities cannot spend or sub-delegate.
- **Aggregate budget reservation**: `parent.totalSpent + parent.totalAllocated + child <= parent.maxTotal`
  prevents double-commitment across the entire tree.
- **Transitive revocation**: revoking any capability invalidates its entire subtree; child revocation
  releases unused allocation back to the parent.
- **Vault accounting**: committed authority tracks unspent root budget; released on revocation.

## Demo video

`demo/intentra-acceptance-demo.mp4` (1:55) — Playwright drives the real Team Vault UI against a live local EVM. Every action is a real signed transaction; every refusal is the actual Solidity revert reason.

The flow: owner grants root → agent A delegates → the child node reads **AWAITING ACCEPTANCE** → the child tries to spend before accepting and the contract refuses → the child accepts → the child delegates deeper → both children try to spend money already reserved for someone else and are refused → one legitimate transfer succeeds with a real transaction hash → the owner revokes the root → the child tries again and the lineage walk finds the revoked ancestor.

13/13 DOM assertions gated the recorded take; contact sheet: `demo/intentra-acceptance-demo-verify.png`. Re-run with `bash ../gapline/scripts/build-video.sh demo/intentra-demo.json demo/video`.

## What is real, and what is not

| Real | Not done |
| --- | --- |
| `IntentraAuthority` deployed on BNB mainnet; deployed bytecode + source verified on BscScan + Sourcify; exact `owner`, `agentIdNFT`, contract-creation receipt + constructor verified | The recorded acceptance demo runs on a **local Hardhat node (chainId 31337)**, labelled as such — it is not presented as BNB mainnet activity |
| Every local demo button sends a real signed transaction on local EVM; refusals are real revert reasons | No real Agent ID-holder mainnet workflow yet |
| Agent ID ownership is checked by `balanceOf` against the official ERC-721 | The local Agent ID is a stand-in contract; mainnet constructor targets `0x60b9262456de011f7d15a54cdd8c48baaa8b022f` |
| Budget reservation + transitive revocation verified by 39 passing tests | **0 of 30** real Agent ID holders have interacted with `0xfFb5509249492b08E64EE71971B6ceEe17DFeafE` — Innovation threshold unmet; Ecosystem Pioneer activity not yet recorded |

## Quick Start (Local Demo)

```bash
cd intentra-bnb
npm install
npx hardhat test        # 39 tests, all passing
node scripts/demo-server.js   # Local Hardhat chain + UI at http://127.0.0.1:5180
```

## BNB Chain Deployment

```bash
# Set your deployer private key and the Agent ID NFT address
export PRIVATE_KEY=0x...
export AGENT_ID_NFT=0x60b9262456de011f7d15a54cdd8c48baaa8b022f

npx hardhat run scripts/deploy.js --network bscMainnet
```

## Agent ID Holder Onboarding

Once deployed, Agent ID holders interact via `onboard.html`:
1. Connect wallet (BNB Chain mainnet)
2. Verify Agent ID against official ERC-721 contract
3. Accept pending delegations or create root authority
4. Each transaction counts toward the 30-holder Innovation Award threshold

## Tests

39 Hardhat tests covering:
- grantRoot: owner-only, Agent ID required, zero maxTotal rejection
- delegate: parent-only, Agent ID required, child Agent ID required, attenuation, double-commitment block
- acceptDelegation: child-only acceptance, no double-accept, revoked parent blocks acceptance
- executeTransfer: agent-only, Agent ID required, inactive capability blocked, replay, per-action limit, budget guard
- revoke: authorization, transitive invalidation, double-revoke, child revocation releases unused allocation via subtree spending
- Vault accounting: committed tracking, release on revoke, subtree spending across delegation tree
- Agent Team Vault: double-commitment proof, budget conservation at every node
- Subtree spending: aggregate spending tracked across delegation tree, deeper nesting accounting

## Evidence

See `EVIDENCE.md` for the complete submission evidence package including the double-commitment
demonstration, Agent ID integration proof, and onchain deployment checklist.

## Files

- `contracts/IntentraAuthority.sol` — Solidity contract
- `test/IntentraAuthority.test.js` — 39 Hardhat tests
- `scripts/deploy.js` — BSC deployment script
- `scripts/demo-server.js` — Local demo server
- `agent-team-vault.html` — Agent Team Vault demo UI
- `onboard.html` — Agent ID holder onboarding page
- `demo/agentid-census.json` — Agent ID holder census (175 holders found)
- `EVIDENCE.md` — Submission evidence package