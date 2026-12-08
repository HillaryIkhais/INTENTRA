# INTENTRA — voiceover script

Founder/product-presenter voice. ~140–155 wpm. Conversational. Scene-matched. Accurate. No invented claims.

**Narrative arc:** Market → Problem → Solution → How it solves → Host ecosystem → User experience + outcome.

**Story skeleton:** Owner → Root Agent → Delegated Agent → Accepted Delegation → Authorised Spending → Unauthorised Attempt → Refusal → Revocation.

(Rendered scenes verify *accepted delegation*, not claimed work acceptance; narration doesn't claim work acceptance.)

## Scene 0

Unrestricted wallet access is dangerous. Agent A gets a zero point six BNB mandate, proposing a zero point four BNB delegation to B.

## Scene 1

With INTENTRA, nothing is spendable yet. A proposal isn't a grant. B has to accept on-chain before any budget goes live.

## Scene 2

So B tries to spend zero point zero five BNB anyway.

## Scene 3

Refused. The contract checks B's accepted status and the whole lineage, not a policy document. Nothing has been spent.

## Scene 4

Once B accepts, its own bounded budget becomes active. B can spend inside what A reserved, but not outside it.

## Scene 5

B can hire C too. But hiring doesn't create extra money. B reserves zero point two BNB for C. C must accept. B's already-promised budget is no longer B's to spend.

## Scene 6

A tries to spend zero point two five BNB. But zero point four is already reserved for B. A only has zero point two left.

## Scene 7

Refused. No matter which agent asks, spent plus reserved can never exceed what was granted at any node.

## Scene 8

B tries the same trick one level down. It wants to spend zero point two five against C's reservation. But only zero point two is available. Same refusal.

## Scene 9

A real spend inside remaining headroom works. A spends zero point one five BNB. You get a real transaction hash. No fake receipts.

## Scene 10

Revoke A's mandate. Everything beneath it dies. B, C, future spending, remaining delegation. Revocation doesn't just stop B. It kills the whole subtree.

## Scene 11

B tries to spend again. The contract walks B's lineage, finds the revoked ancestor, and rejects it. No spending after revocation.

## Scene 12

INTENTRA uses BNB Chain and Agent ID to make agent authority enforceable on-chain. Bounded budgets. Accepted delegation. Agents hiring agents. And revocation that takes down the whole tree. An agent can propose. It cannot authorize.

## Strategic silence

Silence for rendered `Mined` / `Refused` results to remain visible; scene pads; not continuous narration.

## Accuracy

- BNB Chain + Agent ID (ERC-721; local ERC-721 stand-in on local Hardhat; NOT BNB mainnet).
- Real signed transactions; actual Solidity revert reasons; no fake receipts/signatures/tx; refusal + mined shown.
- Concrete amounts checked vs `scripts/demo-server.js` + rendered buttons + contracts: 0.6 root total; 0.25 max per action; 0.4 A→B; 0.2 B→C; 0.05; 0.25; 0.15; BNB (repo prints `$` shorthand in some labels; contract uses native BNB).
- Contract invariant `spent + allocated <= maxTotal` / `spent + reserved <= granted`; accepted; reservations; recursive non-escalating; revocation transitive.
- `An agent can propose. It cannot authorize.`