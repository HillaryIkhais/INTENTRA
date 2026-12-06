# INTENTRA-BNB — Evidence Package

## Submission deadline: December 9, 9:00am WAT (Binance Agent ID)

## Awards to target
- **Application Innovation Award** — first place $10,000 (best fit for technical differentiation)
- **Ecosystem Pioneer Award** — first place $10,000 (based on qualifying on-chain engagement)
- **Innovation Award** — requires 30+ distinct Agent ID-holder addresses interacting with contracts

## Evidence to capture

### 1. Double-commitment demonstration (core differentiator vs AgentMandate)
Record a demonstration showing:
- [ ] Owner grants root authority ($100) to Agent A
- [ ] Agent A delegates $60 to Agent B
- [ ] Agent A attempts to spend $50 while $60 is reserved for B → REVERTED
- [ ] Agent B attempts to spend $25 while $20 is reserved for C → REVERTED
- [ ] Owner revokes Agent A → Agents B and C become unusable
- [ ] All transactions visible on BscScan

### 2. Recursive authority visualization
- [ ] Vault budget, available authority, allocated, spent displayed
- [ ] Delegation tree shown with owner → agent → sub-agent hierarchy
- [ ] Real-time budget accounting visible
- [ ] Agent ID holder verified as root owner

### 3. Agent ID integration
- [ ] Owner verified as Agent ID holder (ERC-721 balanceOf check)
- [ ] Root authority creation restricted to Agent ID holders
- [ ] 30+ distinct Agent ID holders perform the team vault workflow (for Innovation Award)

### 4. Onchain deployment
- [ ] Contract deployed to BNB Chain (testnet or mainnet)
- [ ] Source code verified on BscScan
- [ ] Contract address recorded for submission
- [ ] Open-source code on public GitHub repo

## Code files for evidence
- `contracts/IntentraAuthority.sol` — Solidity contract (recursive attenuation, budget reservation, transitive revocation)
- `test/IntentraAuthority.test.js` — 39 Hardhat tests, all passing
- `agent-team-vault.html` — Agent Team Vault demo frontend
- `scripts/deploy.js` — BSC deployment script
- `hardhat.config.js` — Hardhat configuration

## Tests (39, all passing)
```
npx hardhat test
grantRoot: owner-only, Agent ID required, creation, zero maxTotal ✓
delegate: parent-only, Agent ID required, child Agent ID required, attenuation, double-commitment block, valid ✓
acceptDelegation: child-only, no double-accept, parent revoked blocks, active capability ✓
executeTransfer: agent-only, Agent ID required, inactive capability blocked, replay, per-action limit, budget guard, valid ✓
revoke: authorization, transitive invalidation, double-revoke, child revocation releases unused allocation via subtree spending ✓
vault accounting: committed tracking, release on revoke ✓
Agent Team Vault: double-commitment proof, budget conservation ✓
Agent ID identity gate: ERC-721 balanceOf check, non-holder rejected ✓
Subtree spending: aggregate spending tracked across delegation tree, deeper nesting accounting ✓
Cannot over-delegate after descendant spending consumed allocation ✓
Revoking C directly releases only C's unused allocation to B ✓
B can re-delegate genuinely available authority after downstream spending ✓
Root revocation still invalidates all descendants with subtree spending ✓
Deeper delegation tree produces correct aggregate spending ✓
```

## Registration requirements (Binance)
- [ ] Deployed BNB Chain contract, verified on BscScan
- [ ] Open-source code on public GitHub repo
- [ ] Genuine Agent ID integration (ERC-721 in authorization path)
- [ ] Contract addresses for submission form

## Important notes
- AgentMandate is the main competitor (Agent ID-gated payment mandates) — INTENTRA's differentiator is recursive authority across agent hierarchies
- 30 Agent ID holders qualifies for Innovation Award consideration but does not establish competitive traction
- Focus on Application Innovation Award where technical differentiation fits the rubric
- No fabricated interactions — Binance warns against manipulated volume or mass-created accounts
- Existing projects are permitted — this is a port of NEAR logic to BNB Chain, not a resubmission
