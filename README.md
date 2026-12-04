# INTENTRA on BNB Chain — recursive non-escalating authority for AI agents

**Hackathon:** Binance Agent ID  
**Deadline:** December 9, 9:00am WAT  
**Prize pool:** $60,000 total rewards ($10,000 first in each of two award pools)  
**Status:** Build (per cross-competition register priority #3)

## The problem

AgentMandate already offers Agent ID-gated payment mandates, spending caps, budgets, expiry and revocation. We cannot beat it by making another capped wallet.

**INTENTRA's distinction:** AgentMandate controls what *one appointed agent* can spend. INTENTRA enforces what an *entire hierarchy of agents* may collectively commit — preventing double commitment across nested delegations.

```
Owner --$100--> Agent A --$60--> Agent B --$40--> Agent C

Agent A attempts to spend $50 while $60 is reserved for B.  -> BLOCKED
Agent B attempts to spend $30 while $40 is reserved for C.  -> BLOCKED
Owner revokes A; B and C lose their inherited authority.     -> TRANSITIVE REVOCATION
```

## What was built

This is a Solidity port of the INTENTRA NEAR contract (recursive capability attenuation, aggregate budget reservation, transitive revocation, vault accounting) with Agent ID (ERC-721) integrated into the authorization path.

The NEAR implementation is the foundation:
- 41 contract tests passing (24 inline + 9 sandbox + 8 adversarial/property)
- 25/25 independent RPC verification checks on live testnet
- Deployed testnet contract: `intentra-hb26-v9-owner.testnet`
- TLA+ formal specification proving 5 theorems

## Key invariant

For every capability P:
```
P.total_spent + P.total_allocated <= P.max_total
P.total_allocated == sum(live direct children max_total)
```

For the vault:
```
vault_committed == sum(outstanding authority of live roots) + sum(pending executions)
vault_available == max(0, vault_liquid - vault_committed)
```

## Contract methods

| Method | Caller | Purpose |
|--------|--------|---------|
| `grantRoot` | owner only | Create root capability, reserve vault authority |
| `delegate` | parent agent only | Create attenuated child, reserve budget atomically |
| `executeTransfer` | capability agent only | Authorized transfer with replay protection |
| `revoke` | owner / agent / ancestor | Invalidate capability (transitively affects descendants) |
| `getCapability` / `getLineage` | anyone | Inspect authority |
| `getVault` / `getStats` | anyone | Inspect vault conservation |
| `isAgentIDHolder` | anyone | Check Agent ID ERC-721 holder |
| `registerAgentIDToken` | owner only | Register Agent ID token for an agent |

## Agent ID integration

Only addresses holding a valid Self Agent ID (ERC-721) may be assigned as capability agents. The `registerAgentIDToken` function maps Agent ID token IDs to agent addresses during setup. In the live deployment, this connects to the official Agent ID ERC-721 on BNB Chain.

## Binance eligibility

- ✅ Existing project permitted (ports NEAR logic to BNB Chain)
- ✅ Deployed BNB Chain contract required (compile + deploy via Hardhat)
- ✅ Verified, open-source code on BscScan
- ✅ Genuine Agent ID integration (ERC-721 in authorization path)
- ⚠️ Innovation Award requires 30+ distinct Agent ID-holder addresses interacting with submitted contracts

## Getting started

```bash
cd /Users/ikhaisoshuare/Downloads/HOBBY/intentra-bnb
npm install
npx hardhat compile
npx hardhat test
```

## Test results

Hardhat tests cover:
- grantRoot (owner-only, validation, creation)
- delegate (parent-only, attenuation, aggregate reservation, double-commitment block)
- executeTransfer (agent-only, replay protection, per-action limits, budget guard)
- revoke (authorization, transitive invalidation, double-revoke)
- vault accounting (committed tracking, release on revoke)

## The differentiation

This is not simply resubmitting old work. It is taking the strongest existing implementation (NEAR, 41 tests, live testnet evidence) and bringing its central invariant — **non-escalating recursive authority with double-commitment prevention** — into the BNB Chain ecosystem with Agent ID integration.
