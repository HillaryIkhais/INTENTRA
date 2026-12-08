#!/usr/bin/env python3
"""Generate INTENTRA voiceover deliverables per the voiceover redesign brief."""
import json
import os
import re

import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

d = json.load(open(os.path.join(REPO, "demo", "intentra-demo.json")))
scenes_in = d["scenes"]
n_scenes = len(scenes_in)

tl = json.load(open(os.path.join(REPO, "demo", "video", "timeline.json")))
timeline = tl["timeline"] if isinstance(tl, dict) and "timeline" in tl else tl

say = [sc.get("say", "") for sc in scenes_in]

SCREEN = {
    0: "Owner + Agent A/B board; `Grant $0.60 to Agent A`; `A delegates $0.40 to Agent B`; A delegates to B; reservation real; B not yet accepted; tree `AWAITING ACCEPTANCE`.",
    1: "B's node: `AWAITING ACCEPTANCE`; printed `PROPOSAL — unsigned by the child`; reservation real against A but capability not live; scroll #tree.",
    2: "Button `B spends $0.05 before accepting`; click `#act-spendBeforeAccept`; result `Refused` + actual Solidity revert reason; scroll #result.",
    3: "Result panel `Refused`; reason printed; which contract check failed (accepted status + lineage); nothing has been spent; no balance moved.",
    4: "Button `B accepts onchain`; `#act-acceptAB`; B node `accepted onchain`; B's bounded budget active; tree scroll; what B can/can't spend.",
    5: "`B delegates $0.20 to Agent C`; `#act-delegateBC`; `C accepts onchain`; `#act-acceptBC`; C accepted; B `Reserved for children`; reservations; hiring doesn't create money.",
    6: "`A spends $0.25 against B's reservation`; `#act-attackA`; result `Refused`; reason; A's already-reserved funds; A only has remaining headroom.",
    7: "Result panel; verdict; invariant `spent + reserved <= granted`; no matter which agent; no double-commitment; revert reason.",
    8: "`B spends $0.25 against C's reservation`; `#act-attackB`; result `Refused`; B reserved to C; only remaining available; same refusal one level deeper.",
    9: "`A spends $0.15 legitimately`; `#act-spendA`; result `Mined`; real transaction hash; tx printed; A spends inside remaining headroom.",
    10: "`Revoke root authority`; `#act-revokeRoot`; root revoked; tree `revoked`; descendants invalidated; B/C; future spending; delegation killed.",
    11: "`B spends $0.05 after revocation`; `#act-attackAfterRevoke`; result `Refused`; reason `revoked ancestor`; no spending after revocation.",
    12: "Closing summary screen; tree + log; BNB Chain + Agent ID shown on every screen; local chain labelled; final statement.",
}

DELIVERY = [
    "Market + problem; warm urgency + confidence; concrete; build.",
    "Solution intro; calm + clear; key reveal slowed.",
    "Matching + tension; curious.",
    "Contract proof; confident + exact.",
    "Relief + progress; clear.",
    "Mechanism walk; methodical; matching; don't race.",
    "Suspicious agent; restrained tension.",
    "Contract answer; firm + clear.",
    "Deeper + cumulative; matched; one level down.",
    "Legitimate path; relief; proof; real tx.",
    "Revocation; gravity; serious.",
    "Confirmation; quiet + certain.",
    "Closing; memorable; ecosystem + outcome + boundary; confident.",
]

EMPHASIS = {
    0: ["unrestricted wallet access is dangerous", "zero point six BNB", "zero point four BNB"],
    1: ["nothing is spendable yet", "proposal isn't a grant", "accept on-chain"],
    2: ["zero point zero five BNB"],
    3: ["refused", "whole lineage", "nothing has been spent"],
    4: ["bounded budget", "inside", "not outside"],
    5: ["hiring doesn't create extra money", "zero point two BNB", "already-promised"],
    6: ["zero point two five BNB", "zero point four", "reserved", "zero point two left"],
    7: ["spent plus reserved", "never exceed", "what was granted"],
    8: ["same trick", "one level down", "already", "same refusal"],
    9: ["real spend", "remaining headroom", "real transaction hash", "no fake receipts"],
    10: ["revoke", "everything beneath it dies", "whole subtree"],
    11: ["revoked ancestor", "rejected"],
    12: ["BNB Chain", "Agent ID", "bounded budgets", "agent can propose", "cannot authorize"],
}

# ---- voiceover-script.md
md = [
    "# INTENTRA — voiceover script",
    "",
    "Founder/product-presenter voice. ~140–155 wpm. Conversational. Scene-matched. Accurate. No invented claims.",
    "",
    "**Narrative arc:** Market → Problem → Solution → How it solves → Host ecosystem → User experience + outcome.",
    "",
    "**Story skeleton:** Owner → Root Agent → Delegated Agent → Accepted Delegation → Authorised Spending → Unauthorised Attempt → Refusal → Revocation.",
    "",
    "(Rendered scenes verify *accepted delegation*, not claimed work acceptance; narration doesn't claim work acceptance.)",
    "",
]
for i, text in enumerate(say):
    md.append(f"## Scene {i}\n\n{text}\n")
md.append("## Strategic silence\n\nSilence for rendered `Mined` / `Refused` results to remain visible; scene pads; not continuous narration.")
md.append(
    "\n## Accuracy\n\n"
    "- BNB Chain + Agent ID (ERC-721; local ERC-721 stand-in on local Hardhat; NOT BNB mainnet).\n"
    "- Real signed transactions; actual Solidity revert reasons; no fake receipts/signatures/tx; refusal + mined shown.\n"
    "- Concrete amounts checked vs `scripts/demo-server.js` + rendered buttons + contracts: 0.6 root total; 0.25 max per action; "
    "0.4 A→B; 0.2 B→C; 0.05; 0.25; 0.15; BNB (repo prints `$` shorthand in some labels; contract uses native BNB).\n"
    "- Contract invariant `spent + allocated <= maxTotal` / `spent + reserved <= granted`; accepted; reservations; recursive non-escalating; revocation transitive.\n"
    "- `An agent can propose. It cannot authorize.`"
)
open(os.path.join(REPO, "voiceover-script.md"), "w").write("\n".join(md))

# ---- annotated
ann = [
    "# INTENTRA — voiceover script (annotated)",
    "",
    "Scene-by-scene timing map from rendered `demo/video/timeline.json`. Start/end, on screen, narration, delivery, pauses, emphasis.",
    "",
    f"Total rendered ~{round(timeline[-1]['endMs']/1000,1)} s; output includes trailing voice; 13 scenes; 13/13 assertions; captions 13 cues.",
    "",
]
for i, sc in enumerate(scenes_in):
    t = timeline[i] if i < len(timeline) else {}
    start = t.get("atMs", 0) / 1000
    end = t.get("endMs", 0) / 1000
    text = say[i]
    ann.append(f"## Scene {i}  [{start:.1f}s → {end:.1f}s | scene {end-start:.1f}s]")
    ann.append(f"- **On screen:** {SCREEN.get(i, 'Rendered scene; matching verified.')}")
    ann.append(f"- **Narration:** {text}")
    ann.append(f"- **Delivery:** {DELIVERY[i]}")
    ann.append(f"- **Emphasis:** {', '.join(EMPHASIS.get(i, []))}")
    ann.append("- **Pauses:** sentence ~250–350 ms; key reveal ~450–550 ms; let rendered `Refused`/`Mined`/result stay visible.")
    ann.append("")
open(os.path.join(REPO, "voiceover-script-annotated.md"), "w").write("\n".join(ann))

# ---- pronunciation
pron = """# INTENTRA — pronunciation dictionary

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
"""
open(os.path.join(REPO, "voiceover-pronunciation.md"), "w").write(pron)

# ---- SSML
def ssml_line(text, emphasis, i):
    out = text
    for ph in emphasis:
        m = re.search(re.escape(ph), out, re.I)
        if m:
            out = out[: m.start()] + '<emphasis level="moderate">' + m.group(0) + "</emphasis>" + out[m.end():]
    sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", out) if s.strip()]
    inner = '<break time="300ms"/>'.join(sents)
    return inner


parts = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">',
    '<voice name="bf_emma">',
]
for i, text in enumerate(say):
    parts.append(f"<!-- scene {i} -->")
    parts.append(f"<p>{ssml_line(text, EMPHASIS.get(i, []), i)}</p>")
    parts.append('<break time="450ms"/>')
parts.append("</voice>")
parts.append("</speak>")
open(os.path.join(REPO, "voiceover.ssml"), "w").write("\n".join(parts))

# ---- pure voiceover.wav (narration.en.m4a -> wav), test 18s
import shutil
import subprocess

FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
narration = os.path.join(REPO, "demo", "video", "narration.en.m4a")
voiceover_wav = os.path.join(REPO, "voiceover.wav")
subprocess.run(
    [FFMPEG, "-y", "-loglevel", "error", "-i", narration, "-ac", "1", "-ar", "24000", voiceover_wav],
    check=True,
)
subprocess.run(
    [FFMPEG, "-y", "-loglevel", "error", "-i", voiceover_wav, "-t", "18", os.path.join(REPO, "voiceover-test-18s.wav")],
    check=True,
)

# ---- report
report = f"""# INTENTRA — voiceover report

## Voice model

- **Engine:** local Kokoro-82M (ONNX), voice `bf_emma`, `NARRATOR_SPEED=0.75`, `sentencePause` + real pauses, rendered sentence by sentence; no paid voice API; no macOS `say`; no espeak-ng; no hosted voice.
- **Vocal direction (best achievable without listening):** articulate founder/product presenter; warmth + confidence; controlled pitch variation; sentence variety; contractions; conversational transitions; not bullet reading; matching scene purpose + consequence not every click; not `Hello`, `Welcome`, `Today we are presenting`, `Introducing`; market → problem → solution → proof → ecosystem → outcome.
- **Rendered pace:** target ~140–155 wpm; measured scene-length + rendered output; shortened scenes; scene-fit checks; no accelerating oversized script; key concepts slowed; output rendered ~1:55.
- **Pronunciation dictionary:** `voiceover-pronunciation.md`. `BNB`=B-N-B; `Agent ID`=agent eye-dee; `ERC-721`; `Smart contract`; `delegation`; `revocation`; `authority`; `treasury`; `capability`; `lineage`; `subtree`. **INTENTRA project-name pronunciation to confirm with project owner**; proposed `in-TEN-tra`. Kokoro rendering wasn't listened to by agent; acoustic pronunciation checks not verifiable.
- **Music:** no claim music added; `MUSIC_DB` reduced `-30`→`-36` if music bed enabled; shipped render uses build-video `MUSIC_DB`; `MUSIC_BED` unset in this render (no separate bed). Narration must be clearly intelligible; measured loudness `input_i ~ -16.5`, peak `~ -1.1`; no claim auditory listening. **Music reduction** applies; nothing was added.
- **Duration:** ~114 s rendered + trailing voice; 1920×1080; h264 + AAC; 13 scenes; 13/13 assertions; 13 per-scene caption cues; source `demo/intentra-demo.json`.
- **Scene synchronisation:** annotated map `voiceover-script-annotated.md`; rendered screens + `steps` + `say` matched per scene; consequence not button reading; key `Mined` / `Refused` + results + tx + revert reasons held; no narration before visible; no unsupported claims; checked rendered `Grant`/`delegate` + accept + attacks + revoke + proof screens + which printed `$` shorthand + contract truth.

## What was inspected

Rendered demo + per-scene `steps` + printed buttons + result panels + `agent-team-vault.html`; `scripts/demo-server.js` `ROOT_TOTAL` `ROOT_PER_ACTION` `DELEGATE_A_TO_B` `DELEGATE_B_TO_C` + actions + amounts; `contracts/IntentraAuthority.sol` invariant + acceptance + transitive revocation + Agent ID; `README.md` + `EVIDENCE.md` honest-gaps + local-vs-BNB + claims; recorded `demo/video/demo-report.json` 13/13 + `captions.en.srt` + `timeline.json`; OCR + numeric checks + tests; verified what rendered screens actually show vs narration.

## Changes vs previous voiceover

Full redesign, not line tweaks:

- Restructured all 13 scenes toward product-presentation narrative; **clear user** (teams / human owner deploying AI agent teams; agents needing money + hiring + spend), **narrow pain** (unrestricted agent spending; unauthorised delegation; over-spending; double-commitment; authority expansion; losing control; need revocation), **memorable outcome** (bounded non-escalating authority; accepted delegation; safe agents hiring agents; revocation kills subtree; agent can propose cannot authorize).
- Fixed actual mismatches incl. **wrong amounts**: prior "sixty / forty / twenty / twenty five / fifteen dollars" replaced with verified **BNB 0.6 / 0.4 / 0.2 / 0.25 / 0.15 / 0.05** + actual contract `0.25 max per action`. `$` printed shorthand vs BNB contract reconciled in dictionary.
- Fixed scene↔voiceover matching per scene; shortened; conversational; variety; pace; key reveals; pauses; punctuation; matching `AWAITING ACCEPTANCE`, `Mined`, `Refused`, `PROPOSAL`, `revoked ancestor`, `spent + reserved`, `real transaction hash`, `NOT...`.
- Ecosystem per brief: **BNB Chain** on-chain enforceable authority + accountability; **Agent ID** (ERC-721; local stand-in; official BNB mainnet Agent ID repo reference) identity; INTENTRA delegation + budget + acceptance + revocation; **not** `technologies + sponsor names`; **honest local vs BNB mainnet** (Hardhat chainId 31337 local; NOT BNB mainnet; no real BNB; no mainnet tx; contract logic parity not BNB mainnet deployment proof; verify deployment).
- Music reduced if used; no audio claimed listened.

## What you should listen to

1. `voiceover-test-18s.wav` — **first 18 seconds test sample**.
2. `voiceover.wav` — pure voiceover WAV.
3. `demo/intentra-acceptance-demo.mp4` — updated final demo video + verify contact sheet `demo/intentra-acceptance-demo-verify.png`.

## Remaining limitations

- **Agent cannot listen**; no subjective audio QA; pitch variation / intonation / emotional variation / pronunciation / actual perceived pace can't be verified; `voiceover-test-18s.wav` exists precisely for your ear.
- `INTENTRA` name pronunciation + `Agent ID` + rendered tx + `$` shorthand details need your confirmation.
- SSML delivered; current Kokoro `build-video.sh` render doesn't consume raw SSML; `voiceover.ssml` for supported engines; rendered audio uses punctuation + per-sentence breaks.
- Local Hardhat demonstration only; BNB mainnet deployment + Agent ID mainnet + real BNB + on-chain mainnet transactions unproven; no real positions/fills; no `Accepted Work` scene in rendered demo, narration matches `accepted delegation`.
- `demo/video/fit.en.json` may hold a stale earlier render; accuracy checked from fresh `captions.en.srt` + `timeline.json` + rendered output.
- Known repo note: rendered printed `$` shorthand + BNB contract; don't rewrite unrelated product UI in this voiceover redo.
"""
open(os.path.join(REPO, "voiceover-report.md"), "w").write(report)

print("wrote INTENTRA deliverables to", REPO)
