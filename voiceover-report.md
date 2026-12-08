# INTENTRA — voiceover report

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
