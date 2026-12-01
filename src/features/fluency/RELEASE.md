# Fluency implementation and release gates

## Current application behavior

The Parent home has a MAXX Fluency entry and guarded route, controlled by `fluency_improver`, disabled by default on client and server. The screen reuses the authenticated portal child or dashboard child. Bootstrap verifies current enrollment, school, parent link, assignment year and feature entitlement, then returns a 24-hour offline lease, grade/configuration, consent status and real published chapter identifiers. Full passage retrieval checks school assignment, grade, revision and document checksum. Only authored `semanticContent.passage` blocks within the processing limit are eligible. Missing or uncached passages produce an unavailable state.

Textbook and My Text connect to the native automatic-session controller when verified build assets are installed. Capture follows parent attestation, server consent, OS permission, countdown and exclusive audio ownership. Finalized ASR hypotheses are reconciled in the dedicated worklet runtime. Reports include normalized correct/uncertain/error/repetition/correction counts and distinguish recognized-text accuracy/WCPM from acoustic pronunciation. Interim highlights have a tentative dashed state; committed progress never moves backward. Final reconciliation can differ from live progress. Source observations and drills distinguish recognized text from parent markings.

My Text accepts up to 3,000 original lexical words and stays transient by default. Device saving, account passage saving and result synchronization are separate choices. Pages preserve source spans/global normalized indices, adjustable font size and sentence boundaries. Parent Tap-along uses no microphone and provides only parent-reported progress/timing/omissions/repetitions. It supports saved drafts with stable session identity and elapsed-time resume. Automatic pause/resume retains final segments but interrupted capture must start a new attempt.

Talk accepts an arbitrary topic or one of five draft authored packs, with three starters each and a 20–120 second target. Target expiry pauses capture for explicit finishing. Supported text metrics include duration, elapsed pace, fillers/repetitions and MATTR vocabulary variety when the sample is long enough. The native adapter currently provides no VAD: Flow, Stamina and their combined score are unavailable. Draft packs cannot award keyword coverage.

Current native adapters expose no confidence or acoustic word intervals. Reading Smoothness/Phrasing, articulation rate and combined fluency remain unavailable. Pronunciation is always null/unvalidated. Silence, absent samples, clipping or capture interruption cannot produce automatic accuracy. A nonzero signal does not establish acceptable noise conditions or child-recognition accuracy; those require validation before rollout. No school/exam/mastery outcome is awarded.

Local/account history contains minimal metrics and version identities, without audio, transcripts or default custom-text contents. Same-source comparisons require compatible versions/evidence; incompatible values yield no trend. History is paginated and capped at 100 device entries. Deletion and device-clear actions require confirmation. Offline TTS uses the existing Android installed-voice filter and audio owner; iOS offline voice verification remains unavailable.

## Native build inputs and verification

No npm dependencies or lockfiles were changed. A new local Expo module is automatically discovered by the existing Android project. It is not supported in Expo Go. The Android real implementation compiles against Sherpa-ONNX 2.0.1, Expo 54/RN 0.81.5, Kotlin 2.1.20 and Android SDK 36. The runtime-absent implementation also compiles and reports unavailable; it never emits mock speech. No physical Android device or emulator is connected here.

Verified downloads are recorded in `platform/englishModelEvidence.json` and `platform/nativeRuntimeEvidence.json`:

- Official English model archive: 127,887,156 bytes; SHA-256 `9c559283e8498d3fe95913c79ca1cb454bb26281ac2b102b41306c7d752765d9`.
- Official Android AAR: 49,441,341 bytes; SHA-256 `a8d09d1d32f3eb8520482c6d3d43fae674681c5b050385967c70a3c2c9bf0ee7`.
- Selected quantized encoder, float decoder, quantized joiner, tokens and upstream README each have measured hashes/bytes in the evidence file. This is an English LibriSpeech model, not a validated en-IN/Indian-child model.
- The archive README and upstream model card declare Apache-2.0. Sherpa Apache-2.0 and ONNX Runtime MIT license texts are bundled. Complete the transitive binary notice inventory before distribution; license copies do not establish recognition quality.

Prepare downloaded official artifacts from the frontend root:

```sh
python3 scripts/prepare_fluency_native.py --model /absolute/path/english-model.tar.bz2 --runtime-aar /absolute/path/sherpa-onnx-2.0.1.aar
cd android
./gradlew :maxx-fluency:compileDebugKotlin --offline --console=plain
./gradlew -PmaxxFluencyWithoutRuntime=true :maxx-fluency:compileDebugKotlin --offline --console=plain
```

Preparation checks archive and component hashes, extracts only allowlisted files and atomically replaces the generated vendor directory. JNI dependencies were inspected: the Android adapter needs the JNI and ONNX Runtime libraries, not the unused C/C++ API libraries. arm64 ELF LOAD alignment was inspected as 0x4000; The final APK passes SDK zipalign validation with 16 KB page alignment. Actual 16 KB device execution remains untested. Generated binaries/models are ignored by Git, so a fresh checkout needs preparation to enable ASR. Initial model installation uses bundled app assets and OS package installation. The injected download-installer core has checksum/disk/recovery/activation tests; an actual in-app download/update file port and download UI remain unfinished.

Android uses one mono float AudioRecord stream at 16 kHz, checks the actual configured sample rate, runs decode on a native executor, and clears bounded PCM buffers. iOS source uses AVAudioEngine with actual AVAudioConverter resampling, drains the converter on finalization, limits queued hardware buffers, and clears PCM after processing. Both sources handle cancellation, backgrounding and audio-route interruption without audio files. The native session controller suppresses scores after audio ownership is lost. These are source/compilation claims, not microphone/device test results.

The iOS source and podspec pass Swift parsing and Ruby syntax checks. Full Xcode/iPhoneOS SDK, generated iOS project and verified iOS framework inputs are absent. The publisher-declared Sherpa 2.0.1 static framework checksum is recorded, but the framework bytes and ONNX Runtime 1.28.2 dependency have not been downloaded or linked. Install the separately verified frameworks under `modules/maxx-fluency/ios/vendor`, prepare shared model resources, generate the native project and run CocoaPods/Xcode only in an equipped build environment. The missing-framework branch reports unavailable; actual iOS type checking, linking and inference remain unverified. The config plugin supplies the microphone usage description for generated builds.

## Backend deployment and privacy

The `/api/v1/fluency` namespace includes configuration/bootstrap, authorized chapter passages, consent grant/revoke, idempotent result submissions, paginated results/texts, and explicit custom-text save/delete. Owner/school come from authenticated server context. Every service operation independently rechecks tenant, current child access and enabled feature; microphone consent additionally requires a linked guardian. Current consent is returned on online bootstrap so revocation clears cached permission on renewal. The service never consumes prototype learning scores or fallback children.

Apply `SchoolIMS-Backend/migrations/20261115_fluency_improver.sql` through the reviewed deployment migration process before enabling the feature. `node scripts/migrate_fluency.mjs` provides transactional/advisory-lock/schema-ledger execution. It has NOT been run against a live database here. RLS and tenant constraints have been exercised only in isolated PGlite tests. No feature flag was enabled and no deployment occurred.

The three tables deny direct PUBLIC/anon/authenticated access; service-role operations still require independent service predicates. Tenant triggers verify owner/child membership. Strict schemas reject transcripts, audio and non-null unvalidated pronunciation. General audit logging omits Fluency bodies and query content. Results are explicitly client-reported practice data, not tamper-proof assessments.

The durable queue is scoped by school/account/child and transport pins auth subject/portal context. Account switches invalidate pending work. Stable session IDs make retries idempotent. Deletes replace queued saves and server tombstones block replay. Device clear discards that scope's local cache and pending work; it does not delete already-synced account records. Consent revocation deletes the account owner's results for that child and clears local results/queued submissions. Custom texts require separate explicit deletion.

No raw child audio is uploaded, written to disk or stored in history. Therefore no temporary audio files need a backup exclusion or crash sweep in these adapters. Process death releases in-memory PCM; this still needs a device/cache inspection. Local AsyncStorage data contains scoped practice records and explicitly saved text; it is not an encrypted assessment vault. Server backups remain governed by the school's existing policy.

Server history expires from reads after 90 days. An hourly pg-boss retention job clears expired result bodies while preserving replay-blocking IDs/hashes. Set `FLUENCY_RETENTION_ENABLED=true` when no other pg-boss job enables the worker, and verify worker execution. Deleted custom-text bodies become NULL immediately. Offline leases last at most 24 hours; incompatible configurations are rejected. An offline device cannot learn a new access/consent revocation until online renewal; sync always rechecks server access.

Disable the explicit school feature flag to roll back exposure, retaining tombstones. The client and backend registries both default to disabled. A separately deployed founder console may need its own registry update before it can manage the key.

## Milestone acceptance status

- **M1:** Deterministic contracts, source mapping, bounded alignment, timing/formulas, grade profiles, feedback and golden tests implemented. Android native compilation established; iOS uses the documented-blocker alternative. Runtime/model bytes and hashes pinned for Android. Pronunciation unavailable.
- **M2:** Authorized content, consented native capture/ASR/controller, truthful nullable reports, cleanup source, authorization/RLS, persistence and scoped sync implemented. Acceptance remains unmet until actual assigned textbook capture works on a device offline and staging authorization/RLS checks pass. Dynamic in-app model installation remains incomplete.
- **M3:** All four mode interfaces and controllers, source pagination/drafts, source drills, version-compatible comparisons and history implemented. Acceptance remains unmet for device-proven automatic reading/Talk and reviewed topic content. Unsupported acoustic fields remain null.
- **M4:** Tested unavailable pronunciation boundary, development inspection and human-rating evaluation helper implemented. Licensed phoneme/acoustic model, lexicon/G2P/GOP integration and independent consented child calibration are absent. This milestone is explicitly incomplete; no acoustic score can be enabled by the review helper.
- **M5:** Accessibility labels/targets, reduced motion, lifecycle cancellation, deletion/retention controls, interruption tests and release procedures implemented. Screen-reader, low-end memory/frame-time/thermal/audio, iOS execution and educational calibration measurements remain unperformed.

## Required release procedures

1. Install verified assets and authorized content, disconnect networking, kill/relaunch and read an actual assigned passage. Inspect speech HTTP/DNS traffic, lease expiry and every missing-model dependency. Record real transcripts/errors locally only with separate consent.
2. On a 2–3 GB Android device, measure cold/warm model load, peak RSS, sustained real-time factor, thermals, p50/p95 frame time and cursor latency with a 3,000-word source. Repeat on supported iOS hardware. Desktop unit-test time is not device evidence.
3. Test phone calls, backgrounding, headset/route changes, denied/revoked permissions, another audio owner and cancellation during prepare/finalize. Inspect caches after stop/cancel/failure/process death and verify no audio backups.
4. Against staging, test cross-parent/school IDs, withdrawn assignments/enrollment, account switches during sync, revoked entitlement/consent, modified duplicate payloads, delete/upload races and tombstone replay. Exercise actual RLS roles independently of service tests.
5. Test TalkBack/VoiceOver, maximum system font scale, reduced motion, high contrast and small screens. Confirm progress/errors are understandable without color and controls remain reachable.
6. Complete runtime/model/transitive license review. Collect separately consented multi-rater child speech spanning ages, Indian-English variants and quiet/realistic noise. Separate development/calibration/held-out recordings and report rater disagreement, false acceptance and per-group errors before enabling validated acoustic output.

## Recorded checks

Use the commands below with installed local binaries. Jest uses test-only ports and does not capture audio; backend tests use isolated PostgreSQL in memory.

```sh
./node_modules/.bin/jest --watchman=false --runInBand src/features/fluency/tests src/services/audioOwner.test.ts src/services/authService.switchAccount.test.ts src/features/intelligence-compiler/androidRecognition.test.ts
./node_modules/.bin/tsc -p src/features/fluency/tsconfig.core.json
./node_modules/.bin/eslint src/features/fluency app/Screen/fluency.tsx plugins/withMaxxFluency.js --no-fix
# From SchoolIMS-Backend:
node --test tests/fluency.test.js tests/contentDocumentRevisions.test.js
```

Latest results: 103 frontend tests across nine suites passed; eight backend tests passed (four Fluency and four existing curriculum publication/revision regressions). Scoped strict TypeScript and feature ESLint passed. Production Babel serialization of the alignment/text/native worklet was checked, not device execution. Both runtime-present and runtime-absent Android module compilation passed. Swift parser and podspec Ruby syntax passed.

Expanded TypeScript checking reaches an existing `src/features/app-tour/TourUI.tsx:153` `Text.tabIndex` error through the reused header. The broader existing `services/diaryDigestSchedule.test.js` harness fails before execution because its mocked db module lacks `supabaseAdmin`, required by the pre-existing avatar import chain. These unrelated files were not altered to hide failures. The full four-ABI Android debug APK and Android production JavaScript export both built successfully. The APK is 437,317,734 bytes (universal debug build, not a release-size estimate); all five packaged model components match their pinned hashes, both required native libraries exist for all four ABIs, and license resources are present. The debug APK normally uses Metro and does not establish airplane-mode cold start; the separately exported Hermes bundle is at `/private/tmp/maxx-fluency-export-final`. The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. One concurrent UI test run timed out during heavy native compilation; the subsequent complete run passed all 103 tests with open-handle detection and no reported handles. Live database migration/RLS, microphone, airplane-mode, device performance and human calibration checks remain unperformed.
