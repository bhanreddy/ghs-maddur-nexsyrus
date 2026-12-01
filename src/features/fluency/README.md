# MAXX AI Fluency Improver

The feature includes a deterministic assessment core, a consented native ASR session controller, the four practice-mode interfaces, scoped offline persistence, and dedicated backend content/result routes. Android native source compiles against verified Sherpa artifacts; real-device inference has not been run. The iOS port has syntax checks only. See [RELEASE.md](./RELEASE.md) for implementation status, build commands and the acceptance gates that remain unmet. The feature is disabled by default.

## Run checks

From `SchoolIMS-Frontend`:

```sh
./node_modules/.bin/tsc -p src/features/fluency/tsconfig.json
./node_modules/.bin/jest --watchman=false --runInBand src/features/fluency/tests
node scripts/fluency-native-feasibility.cjs
```

The feasibility probe is read-only and exits **2** when blocked. That is expected in the audited environment; it is not evidence of successful inference. Tests use local test-only ports; production code has no mock recognizer. No npm dependencies or lockfiles were changed. The native module uses explicitly prepared Sherpa/ONNX binary inputs. The backend migration has only been applied in isolated tests.

## Contracts and evidence

`core/` imports no React, native modules, network, filesystem or clocks. Callers inject finalized hypotheses, configuration, monotonic intervals and explicit history. Recognition events include session ID, stable segment ID/order, revision, interim/final flag and arrival time. New revisions replace previous segment words. Final segments are immutable. An ASR provider emitting cumulative text must keep one segment ID until endpoint finalization, not create a segment for each callback.

`platform/` owns native integration and model policy. A missing native module or runtime reports unavailable and cannot capture. The Android module owns one 16 kHz AudioRecord stream and feeds real PCM into Sherpa on a native worker. The iOS source uses AVAudioEngine/AVAudioConverter, a bounded worker queue and the Sherpa C API; linking remains unverified. Neither port writes audio files or uses network speech. Buffers are cleared after consumption and every terminal path releases capture. These cleanup paths still require device verification.

The application obtains a current parent consent receipt before requesting OS microphone permission, then acquires shared audio ownership and runs the countdown. Recognition revisions replace hypotheses and finalization returns endpoint events as well as emitting them, preventing event/promise ordering losses. Pause/resume namespaces native segments and excludes explicit pauses from reading elapsed time. Backgrounding, lost audio ownership and capture errors invalidate the attempt instead of silently assessing missing audio.

`alignmentWorker.native.ts` uses the installed Worklets 0.5 API for final alignment in a dedicated runtime. The real session controller awaits that worker and passes its alignment into `assessReading`; the UI does not recompute final dynamic programming. Babel serialization and TypeScript compatibility are checked; execution on Hermes/native devices is not checked. The web worker rejects rather than falling back to synchronous UI work. The synchronous `assessReading` entry point remains useful for tests/offline jobs.

Every metric contains value/null, unit, provenance, quality, formula version and a null reason. The quality field describes timing evidence, not a calibrated recognition probability. Text-derived metrics use `estimated`. Missing ASR confidence stays missing. A low supplied confidence marks a match uncertain; the provisional 0.65 cutoff is not calibrated child-speech confidence. Model release needs a measured quality gate; callers must supply `inputQuality: insufficient` for unusable audio. Pronunciation always returns null/unvalidated.

## Normalization, alignment and counting

Formula version: `fluency-1.0.0`. All calculations are provisional product heuristics requiring educator calibration.

- UTF-16 source offsets and original source-word indices survive lowercasing, punctuation, configured spelling variants, configured contractions and number expansion. Counting uses **normalized word units** on both sides. For example, `can't` and `can not` each contribute two units; `21` and `twenty one` each contribute two. UI must explain this convention rather than label these counts original printed-word counts.
- Integers through 999,999,999 use international English number names; decimals use `point` and individual digits, and leading zero strings use digits. Larger numbers remain literal; Indian lakh/crore equivalences and ambiguous contractions are not inferred. Configured expansions can extend authored equivalents. Text remains plain text and must never be passed to an HTML renderer.
- Reference passages permit 3,000 original lexical words and 120,000 characters; normalized/hypothesis inputs have a separate 6,000-unit cap. Nursery–UKG page targets are 8–15 original words, C1 20–30, C2 30–45, C3–5 45–70. Sentence boundaries are preferred; unusually long sentences split at word boundaries. Known abbreviations/initials do not end a sentence. Expanded units are never split between pages. Page text concatenates to the original source.
- Banded dynamic programming uses exact 0, phonetic-near 0.35, substitution/deletion 1 and insertion 0.8; deterministic ties prefer diagonal, deletion, then insertion. Phonetic similarity only changes placement; its observation remains Unclear. The default corridor is 96 units. Paths touching its boundary return unavailable instead of inventing a full alignment.
- A free suffix leaves unread trailing reference words unattempted. Final reconciliation repairs trailing insertions that have a forward exact anchor within 12 units; recovery up to 48 units requires two adjacent exact anchors. It then realigns the attempted prefix with a fixed end. This explicitly avoids the cheap-insertion ambiguity while bounding recovery.
- Live matching uses a 12-unit forward window and six-unit repetition context. Two distinct revisions agreeing on the tentative endpoint, or a final event, can commit; the committed cursor never moves backward. Final recovery requires two adjacent matches. The event reducer must accept an event before it is passed to the guide. Final reconciliation may differ from live highlights.
- Repetitions are insertion units recognized in repeated text context, and are a **subset** of insertions. `selfCorrections` counts an inserted `sorry` cue followed by a matched word; this is a narrow text-pattern heuristic, not a claim about intent. It is also a descriptive count, not another WER penalty. For example, `the bright the bright bird` counts two insertions; `the blue sorry red bird` against `the red bird` counts two insertions and one correction cue.
- Accuracy = correct/attempted reference units; completion = attempted/total reference units. Conservative WER = (substitutions + deletions + insertions + uncertain units)/attempted. WER can exceed 100%. All-wrong/unanchored speech supplies insufficient evidence rather than a fabricated zero score. Low-quality input and Tap-along never produce automatic word judgments.
- Aggregation selects the latest revision per stable page ID and sums counts and elapsed durations. Conflicting duplicate revisions are rejected. Resume callers must assess disjoint global reference ranges; overlapping page ranges must not be submitted as different IDs.

## Timing and scores

Recording and reading intervals are injected monotonic times. Reading starts at the app's explicit post-countdown start and ends at the final stop; natural pauses remain included. App pauses are unioned and subtracted; countdown is outside the reading interval. VAD spans are unioned, clipped and have app pauses subtracted. Word times must come from acoustic evidence, not callback arrival time or VAD boundaries. Estimated distributions never enable acoustic scoring.

- WPM = aligned spoken units / reading elapsed minutes. WCPM = correctly matched reference units / reading elapsed minutes. Articulation rate uses active-speech minutes only when measured acoustic segmentation exists. These rates are not artificially clamped.
- Pace is 100 inside [L,U], decays linearly to zero at 0.5L below and 2.5U above, and is clamped to 0–100. Rushing requires WCPM > 1.25U and accuracy < 85%.
- Smoothness requires measured, valid acoustic word intervals and adjacent exact aligned pairs. For each pair, exclude app pauses from the gap; subtract a grace of 500 ms inside a phrase, 900 ms at a clause, or 1,500 ms at a sentence. Smoothness = clamp(100 × (1 − sum(excess gaps)/(pair count × 2,000 ms))). It measures excess gap burden, not vocal expression.
- Phrasing additionally requires at least one mapped punctuation boundary. For each boundary, score = clamp(100 × (1 − max(0,minimum−gap)/minimum − max(0,gap−grace)/2,000)). Minimum pauses are 150 ms at clauses and 250 ms at sentences. Average the boundary scores. No punctuation evidence means unavailable.
- Fixed grade weights and WCPM bands match the implementation prompt. No missing component is redistributed. Minimum attempted units before an aggregate: Nursery/LKG/UKG 5, C1 15, C2 20, C3–5 25. `eligibleForMastery` additionally requires 80% completion; it means evidence eligibility, **not** a mastery award or validated educational level. No levels are implemented in M1.
- Scores use 0–100 clamps where specified and two-decimal display rounding. Raw counts/time remain available; rounded components feed the current version's aggregate. New rounding/formula choices require a configuration version change.

Talk has a separate 50% Flow, 30% Variety, 20% Stamina profile. At least ten recognized units and usable input are required. Fillers are configured exact tokens; repetition counts adjacent identical units. Both rates use per-100-unit denominators. Flow = clamp(100 × (1 − excess internal VAD gaps/elapsed) − 2×fillersPer100 − 2×repetitionsPer100); gaps allow 500 ms and exclude app pauses. Variety = 100×mean type-token ratio across all 25-unit windows. Samples shorter than 25 receive null Variety and null aggregate. Stamina = clamp(100×elapsed/target), requiring active speech at least half the elapsed interval; target is 20–120 seconds. Missing components block the aggregate. Keyword coverage requires an explicitly selected reviewed pack and exact normalized keyword phrases; drafts and arbitrary topics receive null. No semantic relevance, grammar, emotion or personality claims are produced.

## Authored feedback and comparison

`authored-1` contains evidence predicates, severity, audience, three wording variants and exercises. It selects at most one supported strength and three improvements, with deterministic severity/recent-history ordering. Variant rotation takes explicit prior selections. Unsupported evidence yields no invented praise. Faster-pace advice requires accuracy ≥95% and a below-band WCPM. Five authored topic drafts are included for content-team review; they cannot award keyword scores while draft.

History comparison requires matching assessment/config/content/engine/model versions, content ID, mode, grade, timing quality and capability profile, plus metric unit/provenance/version. An incompatible or missing value produces null, never a progress claim.

## Integration and release evidence

[RELEASE.md](./RELEASE.md) records the current UI/backend/native behavior, exact verified artifacts, reproducible preparation/build commands, retention/deletion procedures, and unperformed checks. Formula/configuration changes require updating the backend `services/fluency/assessmentConfig.json` snapshot and the pinned contract digests in both test suites. Bootstrap rejects a differing configuration and offline practice rejects incompatible cached configurations.

The two decisive golden cases pass: 40 correct normalized units in 30 seconds produces 100% accuracy and 80 WCPM; stopping at 60% completion leaves the unread suffix unattempted. These are algorithm tests, not child-speech validation.

Production does not import calibration inspection or mocks. The development-only inspection helper can expose revisions, alignment and metric components locally without automatic logging or retention. Human-rating evaluation tooling cannot enable pronunciation scoring.

Pronunciation is unavailable/unvalidated throughout. Current native recognition supplies neither measured VAD spans nor precise word intervals; Smoothness/Phrasing, articulation rate, Talk Flow/Stamina and aggregates depending on them remain null. Subword timestamps and callback arrival times are not promoted into word boundaries. The English model is not verified for Indian child speech or `en-IN`.

Primary sources used to implement the adapter: [Sherpa v2.0.1 runtime](https://github.com/k2-fsa/sherpa-onnx/tree/v2.0.1), [publisher iOS manifest](https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.1/Package.swift), [English model documentation](https://k2-fsa.github.io/sherpa/onnx/pretrained_models/online-transducer/zipformer-transducer-models.html), and [upstream model card](https://huggingface.co/desh2608/icefall-asr-librispeech-pruned-transducer-stateless7-streaming-small).
