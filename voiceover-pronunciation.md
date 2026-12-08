# INTENTRA — pronunciation dictionary

## Project name

| Term | Pronunciation |
| --- | --- |
| **INTENTRA** | **Pronunciation to confirm with the project owner.** Proposed `in-TEN-tra` / `in-TEN-truh`; not invented as canonical. If rendered TTS reads it letter-wise or wrong, use the engine's pronunciation lexicon. |

## Blockchain + identity

| Term | Pronunciation |
| --- | --- |
| **BNB** | `B-N-B` (letter by letter); BNB Chain |
| **BNB Chain** | `B-N-B chain` |
| **Agent ID** | `agent eye-dee`; Agent ID = identity requirement; official Agent ID ERC-721; local ERC-721 stand-in on local Hardhat |
| **ERC-721** | `E-R-C seven twenty-one` |
| **ERC-8004** | `E-R-C eight-thousand four` if used; not in this demo voiceover |
| **Smart contract** | `smart contract`, connected |
| **On-chain / onchain** | `on-chain`; rendered INTENTRA uses `onchain` + `on-chain` spellings; both `ON-chayn` |
| **Contract** | `KON-trakt`; contract-enforced; `IntentraAuthority.sol`; `AgentMandate` contrast only |
| **Celo** | KORIN repo reference only; NOT in INTENTRA video; do not let TTS insert it |
| **Hardhat** | `HARD-hat`; local Hardhat chainId 31337; local chain; NOT BNB mainnet |
| **Mainnet** | `MAIN-net`; BNB mainnet not claimed; local demonstration labelled |

## Authority vocabulary

| Term | Pronunciation |
| --- | --- |
| **Delegation** | `dee-li-GAY-shun`; delegated; proposed-not-accepted; accepted delegation |
| **Delegate** | `DEH-li-gate`; B delegates; A delegates; hiring other agents |
| **Child agent / parent agent** | `child` + `parent` + `agent`; child must explicitly accept; rendered B/C are children of A; B root child |
| **Owner** | `OW-nur`; human operator; root authority granter/revoker; team treasury |
| **Treasury** | `TREZH-er-ee`; shared funds; what you granted |
| **Capability** | `kap-uh-BIL-ih-tee`; rendered `capability`; capabilities; root capability; remaining |
| **Authority** | `uh-THOR-ih-tee`; bounded financial authority; non-escalating authority; revoked ancestor |
| **Bounded budget** | `bounded budget`; `MAX TOTAL`; `MAX PER ACTION`; max per action; max authority |
| **Mandate** | `MAN-dayt`; Agent A's mandate; root mandate; rendered `mandate` in voiceover; UI says `root authority` |
| **Accepted** | `ak-SEPT-id`; accepted onchain; accepted status; `AWAITING ACCEPTANCE` = not accepted |
| **Acceptance** | `ak-SEP-tuhns`; child acceptance; accepted work NOT claimed |
| **Reserved / reservation** | `rih-ZURVD` / `reh-zer-VAY-shun`; already-promised; `totalAllocated`; `spent + reserved`; `Reserved for children` |
| **Spent** | `spent`; `totalSpent`; `spent + allocated + child <= maxTotal`; `Spent` balance |
| **Spent + reserved** | `spent plus reserved can never exceed what was granted`; `spent + reserved <= granted` |
| **Allocated** | `uh-LAH-kay-tid`; `totalAllocated`; `Reserved for children` |
| **Headroom** | `HED-room`; remaining headroom; remaining available; inside remaining headroom |
| **Double-commitment** | `DUH-buhl kuh-MIT-ment`; double-commitment rejection; already-promised; over-commit; over-spend; attacks |
| **Revocation** | `rev-uh-KAY-shun`; revoke; revoked; `#act-revokeRoot`; revoking; root revocation; revoke root authority |
| **Revoked ancestor** | `rev-OHKD AN-seh-stur`; `revoked ancestor`; lineage finds revoked ancestor |
| **Subtree** | `SUB-tree`; whole tree; everything beneath; entire subtree; descendants; root + children + children-of-children |
| **Lineage** | `LIN-ee-ij`; lineage walk; chain checked; parent lineage; `lineage 2-4` rendered |
| **Transitive revocation** | `trans-IT-iv rev-uh-KAY-shun`; transitive invalidation |
| **Non-escalating** | `non-es-KAY-lating`; no authority expansion; can't create extra money; financial authority never expandable |
| **Recursive** | `rih-KUR-siv`; recursive non-escalating authority; agents hiring agents |
| **Real transaction hash** | `real transaction hash`; `Mined`; `tx`; no fake receipts |
| **Refused** | `rih-FYOOZD`; `Refused` verdict; rejected; revert; `Same refusal`; no spending |
| **Proposal** | `pro-PAH-zal`; proposed; proposal isn't a grant; `PROPOSAL — unsigned by the child`; agent can propose cannot authorize |

## Amounts (rendered + contract truth)

- Zero point six BNB = `$0.60` rendered shorthand; ROOT_TOTAL `0.6`; `$0.60 total authority, $0.25 max per action` printed.
- Zero point two five BNB max per action = `ROOT_PER_ACTION 0.25`.
- Zero point four BNB A→B = `DELEGATE_A_TO_B 0.4`; rendered `A delegates $0.40 to Agent B`.
- Zero point two BNB B→C = `DELEGATE_B_TO_C 0.2`; rendered `B delegates $0.20 to Agent C`.
- Zero point zero five BNB = `0.05`; rendered `B spends $0.05 before accepting`.
- Zero point two five BNB = `0.25`; rendered `$0.25` attacks; `A spends $0.25 against B's reservation`.
- Zero point one five BNB = `0.15`; rendered `A spends $0.15 legitimately`.
- Zero point two left / only zero point two available = A remaining `maxTotal - spent - allocated`; B remaining; don't round inaccurately.

## Local vs BNB mainnet

- Say **local Hardhat** + **local chain** + **local EVM** + chainId 31337 for demo; **not BNB mainnet**; **not real BNB**; contract logic + authorization parity claimed, BNB mainnet deployment unproven; verify current deployment status before BNB mainnet; Agent ID = local stand-in on demo chain; `0x60b9262456de011f7d15a54cdd8c48baaa8b022f` BNB mainnet Agent ID contract in repo but NOT claimed used in demo.
