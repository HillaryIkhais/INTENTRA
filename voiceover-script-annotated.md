# INTENTRA — voiceover script (annotated)

Scene-by-scene timing map from rendered `demo/video/timeline.json`. Start/end, on screen, narration, delivery, pauses, emphasis.

Total rendered ~111.9 s; output includes trailing voice; 13 scenes; 13/13 assertions; captions 13 cues.

## Scene 0  [0.2s → 11.5s | scene 11.4s]
- **On screen:** Owner + Agent A/B board; `Grant $0.60 to Agent A`; `A delegates $0.40 to Agent B`; A delegates to B; reservation real; B not yet accepted; tree `AWAITING ACCEPTANCE`.
- **Narration:** Unrestricted wallet access is dangerous. Agent A gets a zero point six BNB mandate, proposing a zero point four BNB delegation to B.
- **Delivery:** Market + problem; warm urgency + confidence; concrete; build.
- **Emphasis:** unrestricted wallet access is dangerous, zero point six BNB, zero point four BNB
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 1  [11.5s → 20.9s | scene 9.3s]
- **On screen:** B's node: `AWAITING ACCEPTANCE`; printed `PROPOSAL — unsigned by the child`; reservation real against A but capability not live; scroll #tree.
- **Narration:** With INTENTRA, nothing is spendable yet. A proposal isn't a grant. B has to accept on-chain before any budget goes live.
- **Delivery:** Solution intro; calm + clear; key reveal slowed.
- **Emphasis:** nothing is spendable yet, proposal isn't a grant, accept on-chain
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 2  [20.9s → 26.1s | scene 5.2s]
- **On screen:** Button `B spends $0.05 before accepting`; click `#act-spendBeforeAccept`; result `Refused` + actual Solidity revert reason; scroll #result.
- **Narration:** So B tries to spend zero point zero five BNB anyway.
- **Delivery:** Matching + tension; curious.
- **Emphasis:** zero point zero five BNB
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 3  [26.1s → 34.5s | scene 8.4s]
- **On screen:** Result panel `Refused`; reason printed; which contract check failed (accepted status + lineage); nothing has been spent; no balance moved.
- **Narration:** Refused. The contract checks B's accepted status and the whole lineage, not a policy document. Nothing has been spent.
- **Delivery:** Contract proof; confident + exact.
- **Emphasis:** refused, whole lineage, nothing has been spent
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 4  [34.5s → 42.2s | scene 7.7s]
- **On screen:** Button `B accepts onchain`; `#act-acceptAB`; B node `accepted onchain`; B's bounded budget active; tree scroll; what B can/can't spend.
- **Narration:** Once B accepts, its own bounded budget becomes active. B can spend inside what A reserved, but not outside it.
- **Delivery:** Relief + progress; clear.
- **Emphasis:** bounded budget, inside, not outside
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 5  [42.2s → 51.7s | scene 9.5s]
- **On screen:** `B delegates $0.20 to Agent C`; `#act-delegateBC`; `C accepts onchain`; `#act-acceptBC`; C accepted; B `Reserved for children`; reservations; hiring doesn't create money.
- **Narration:** B can hire C too. But hiring doesn't create extra money. B reserves zero point two BNB for C. C must accept. B's already-promised budget is no longer B's to spend.
- **Delivery:** Mechanism walk; methodical; matching; don't race.
- **Emphasis:** hiring doesn't create extra money, zero point two BNB, already-promised
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 6  [51.7s → 59.0s | scene 7.3s]
- **On screen:** `A spends $0.25 against B's reservation`; `#act-attackA`; result `Refused`; reason; A's already-reserved funds; A only has remaining headroom.
- **Narration:** A tries to spend zero point two five BNB. But zero point four is already reserved for B. A only has zero point two left.
- **Delivery:** Suspicious agent; restrained tension.
- **Emphasis:** zero point two five BNB, zero point four, reserved, zero point two left
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 7  [59.0s → 68.5s | scene 9.4s]
- **On screen:** Result panel; verdict; invariant `spent + reserved <= granted`; no matter which agent; no double-commitment; revert reason.
- **Narration:** Refused. No matter which agent asks, spent plus reserved can never exceed what was granted at any node.
- **Delivery:** Contract answer; firm + clear.
- **Emphasis:** spent plus reserved, never exceed, what was granted
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 8  [68.5s → 78.5s | scene 10.0s]
- **On screen:** `B spends $0.25 against C's reservation`; `#act-attackB`; result `Refused`; B reserved to C; only remaining available; same refusal one level deeper.
- **Narration:** B tries the same trick one level down. It wants to spend zero point two five against C's reservation. But only zero point two is available. Same refusal.
- **Delivery:** Deeper + cumulative; matched; one level down.
- **Emphasis:** same trick, one level down, already, same refusal
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 9  [78.5s → 88.8s | scene 10.3s]
- **On screen:** `A spends $0.15 legitimately`; `#act-spendA`; result `Mined`; real transaction hash; tx printed; A spends inside remaining headroom.
- **Narration:** A real spend inside remaining headroom works. A spends zero point one five BNB. You get a real transaction hash. No fake receipts.
- **Delivery:** Legitimate path; relief; proof; real tx.
- **Emphasis:** real spend, remaining headroom, real transaction hash, no fake receipts
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 10  [88.8s → 97.1s | scene 8.3s]
- **On screen:** `Revoke root authority`; `#act-revokeRoot`; root revoked; tree `revoked`; descendants invalidated; B/C; future spending; delegation killed.
- **Narration:** Revoke A's mandate. Everything beneath it dies. B, C, future spending, remaining delegation. Revocation doesn't just stop B. It kills the whole subtree.
- **Delivery:** Revocation; gravity; serious.
- **Emphasis:** revoke, everything beneath it dies, whole subtree
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 11  [97.1s → 105.3s | scene 8.2s]
- **On screen:** `B spends $0.05 after revocation`; `#act-attackAfterRevoke`; result `Refused`; reason `revoked ancestor`; no spending after revocation.
- **Narration:** B tries to spend again. The contract walks B's lineage, finds the revoked ancestor, and rejects it. No spending after revocation.
- **Delivery:** Confirmation; quiet + certain.
- **Emphasis:** revoked ancestor, rejected
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.

## Scene 12  [105.3s → 111.9s | scene 6.6s]
- **On screen:** Closing summary screen; tree + log; BNB Chain + Agent ID shown on every screen; local chain labelled; final statement.
- **Narration:** INTENTRA uses BNB Chain and Agent ID to make agent authority enforceable on-chain. Bounded budgets. Accepted delegation. Agents hiring agents. And revocation that takes down the whole tree. An agent can propose. It cannot authorize.
- **Delivery:** Closing; memorable; ecosystem + outcome + boundary; confident.
- **Emphasis:** BNB Chain, Agent ID, bounded budgets, agent can propose, cannot authorize
- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.
