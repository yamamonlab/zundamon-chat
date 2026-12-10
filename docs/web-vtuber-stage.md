# Web VTuber stage — first increment

## Run

```sh
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1
```

Open the localhost URL printed by Vite. This is a Web app, not a new native package.
The existing local Ollama / Whisper / VOICEVOX contract remains in force; see README.
No API keys or microphone data are sent to the sprite generator at runtime.
Do not expose the development proxy to a public network.

The existing shell is preserved in `LegacyCompanionApp.tsx`. Tauri always routes there;
browser users can also explicitly open `?view=companion` for the existing PiP and atlas UI.
The new Web surface is the default only for browsers. Native packaging/configuration is unchanged.

The home screen shows the portrait, conversation status, voice start/end and optional text input.
Response text is shown only in the separate History dialog, not beneath the character.
Settings contains model selection, service recovery guidance and the scenario editor
(see [scenario mode](scenario-mode.md)).
Microphone permission is requested only by starting voice chat. Browser notification prompts,
periodic notifications and desktop installation prompts are not part of this web surface.

## Implemented vs deferred

| Implemented in this increment | Not a completed capability |
| --- | --- |
| Large portrait; fixed body with independent mouth/eye regions | Live2D rig, head tracking, independent hair/hand motion |
| Amplitude-based mouth open/close; independent blinking | VOICEVOX mora/phoneme timing and visemes |
| Response text in the combined History dialog; no stage subtitles | Shared voice/text LLM context |
| Explicit stop/cancel; synthesis ordering and playback cleanup | Automatic acoustic barge-in and measured echo cancellation |
| Local services in a browser | Hosted multi-user service, native packaging |

The system still listens and responds in turns. Use the stop button to interrupt it.
The voice loop starts recording at detected speech onset; bounded pre-roll remains future work,
so initial syllables may be lost. Headphones are recommended for the live voice trial.
Text history is local to this browser; voice history is session-local. Opening history does not
imply that both modes currently share the same model context.

## Target architecture

Next, consolidate the two hooks into one ConversationSession owning the messages, microphone,
generation ID, AbortController and playback queue. Text and transcription should enter the same
turn handler. Each utterance should carry sequence, text, emotion, audio and timing metadata.
Playback currentTime—not token arrival—should drive approximate VOICEVOX mora-based mouth cues;
stage captions are intentionally omitted. Only after stop/restart and ordered playback are tested should VAD remain active during
playback for acoustic barge-in. Measure echo behavior with actual speakers and microphones first.

Accept the fuller VTuber experience only after 10 live turns, 5 interruptions, no stale audio,
no overlapping streams, retained mixed-mode context and measured response latency. Automated
fixtures do not establish microphone/AEC quality or those live acceptance results.

## sprite-gen reference / scope

Reference: [aldegad/sprite-gen](https://github.com/aldegad/sprite-gen/tree/3e90668b3391f96a8368ff83e44dcd675dbcdcf5),
version 2.1.0, commit `3e90668b3391f96a8368ff83e44dcd675dbcdcf5`.
The actual LICENSE is Apache-2.0; NOTICE also identifies MIT-attributed components.
No upstream code, skills, hooks or dependency trees were copied or installed here.
The reviewed method is used as a design reference, not as a new global harness policy.

- [Run contract](https://github.com/aldegad/sprite-gen/blob/3e90668b3391f96a8368ff83e44dcd675dbcdcf5/docs/run-contract.md): base → generation → extraction → curation → atlas.
- [Architecture](https://github.com/aldegad/sprite-gen/blob/3e90668b3391f96a8368ff83e44dcd675dbcdcf5/docs/architecture.md): runtime consumes explicit absolute frame rectangles.
- [Layer tracks](https://github.com/aldegad/sprite-gen/blob/3e90668b3391f96a8368ff83e44dcd675dbcdcf5/docs/layer-tracks.md): independent layers are optional, not mandatory complexity.

This product uses an independently authored smaller contract: one fixed body and two face overlays.
The upstream license does **not** establish rights to Zundamon artwork or voice branding.

## Asset source of truth / retention

Product-required retained asset: `public/images/zundamon/vtuber/portrait-sheet-v1.png`.
Reason: the primary Web character renderer needs this source sheet at runtime.
It is a new built-in image_gen prototype, not official artwork. Source dimensions: 2172 × 724 RGBA.
SHA-256: `6555771ac046c22573376623a50f2ea8cb1aed1457102437215e14d95784ec79`.
Creation date: 2026-09-11. No reference artwork was supplied to this generation call.
Character terms, visual fidelity to the official character and public-use approval remain unverified.

`src/assets/portrait-manifest.json` is the sole rectangle/anchor/motion/provenance contract.
SVG reads the full PNG through bounded source viewports; it does not guess equal cells at runtime.
The first body remains visible in every state. Mouth and eyes independently overlay skin regions.
There is no derived PNG atlas to rebuild: the source PNG and reviewed manifest are the runtime assets.
Keep screenshot/contact-sheet QA under the external workspace artifact root, outside Git.

Generation is not deterministic. To replace a sheet, use the prompt below, save a versioned file,
inspect alpha and identity consistency, measure source rects/anchors, then update the manifest and
hash. Reject checkerboard backgrounds, clipped hair, skin seams, gaze drift and body jumps.
The older novel-game 8×3 source has a baked checkerboard and clipped cells; it is not promoted here.

## Generation prompt (built-in image_gen)

> Use case: stylized-concept. Asset type: production animation sprite strip for a Japanese Zundamon AI VTuber web app. Draw Zundamon (ずんだもん), familiar green short bob hair, two edamame-pod-shaped hair tufts, amber/reddish brown eyes, white blouse with green bow and dark green pinafore, friendly fully clothed anime character. Polished delicate 2D anime VTuber illustration, NOT tiny super-deformed mascot. Exactly THREE same-size waist-up front-facing portraits in ONE horizontal row with generous equal spacing. Target wide 3:1 canvas. Cell 1: eyes open looking directly at viewer, gentle smile with mouth CLOSED. Cell 2: IDENTICAL eyes open and body, ONLY mouth is open speaking. Cell 3: IDENTICAL body and CLOSED mouth as first, ONLY eyes closed for blink. Lock head, hair, clothing, shoulders and torso pixel-aligned across cells; same scale and baseline, no gestures, no head tilt. Entire hair tufts and torso must remain inside each cell with padding. Genuinely transparent background with alpha, NO checkerboard, no floor/shadow, no labels, text, watermark, grid, scenery or props. Clear face readable in a 500px tall web stage. This is a prototype illustration, not an official licensed asset.

## Verification

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm test:guards
# Fast deterministic UI loop while a type-level RED test is being implemented:
pnpm exec playwright test --config e2e/stage.config.ts
# With the local preview running on port 5173; output must be outside the repo:
node scripts/capture-vtuber-stage.mjs /path/to/artifacts/zundamon-chat/your-run
```

The capture command uses an isolated headless test browser, no user's browser profile. Main screen
captures use real service health, while the two portrait-only captures are explicitly labeled
amplitude fixtures, not evidence of live speech recognition or synthesis.

## 2026-09-11 verification record

- Lint and TypeScript: pass. Built-preview E2E: 8 pass; unit tests: 96 pass;
  novel-game regression: 3 pass; guards including the real PNG dimensions/hash: 16 pass.
- Focused coverage for `audioQueue`, `appSurface`, `vtuberPortrait`: 98% statements,
  88.33% branches, 100% functions, 99.3% lines. These are scoped metrics, not whole-app coverage.
  The React audio hooks still do not have a dedicated unit-level race harness.
- E2E exercises settings/history, 320px layout, denied microphone access, late microphone
  acquisition after stop, pending-text cancellation, no autoplay of saved history, alternate
  installed model selection and the existing companion surface.
- Actual local `gemma4:12b-mlx` produced Japanese replies; VOICEVOX playback started and ended,
  and an open-mouth state was observed during actual playback. In the final single short-turn
  check, response text appeared after about 10.9s and playback ended after about 13.8s.
  Earlier checks took about 15–20s for response capture. These are not a controlled latency
  benchmark or evidence of low-latency realtime conversation.
- Whisper was disconnected. No microphone/ASR 10-turn trial, acoustic interruption test,
  physical-speaker quality check or fresh native OS smoke is claimed.
- Native routing is unit-tested and the preserved companion screen is browser-smoke-tested;
  no native settings, build packaging or production deployment were changed.
- The optional DESIGN.md validator referenced by frontend-labs was unavailable at its documented
  path; design and screenshot review were performed manually instead.

To reproduce the live text/TTS trial (sends one short greeting request to your local model):

```sh
node scripts/capture-vtuber-stage.mjs /path/to/artifacts/zundamon-chat/live-run gemma4:12b-mlx
```

Select an installed conversational model under Settings → 実行モデル before trying text chat
when the preset is not installed. Do not select an embedding-only model.

## Responsive conversation settings (2026-09-12)

- Web Settings → 応答モード defaults to 会話 (`think: false`). 熟考 sends `think: true`.
  The same selection applies to typed and microphone turns and is saved locally as a boolean.
  Change it only while the conversation is stopped; unsupported models may reject thinking options.
- The shared adapter explicitly defaults to thinking off, including callers from the legacy view.
  No model downloads, history truncation, VAD threshold changes, or backend configuration changes
  are part of this increment. The existing 1–3 sentence prompt and sentence-by-sentence voice
  synthesis remain in place. Typed replies still synthesize after text generation finishes.
- Settings → 直近の音声会話の待ち時間 shows five cumulative milestones: ASR completion,
  first visible reply content, first speakable sentence, first successfully synthesized audio,
  and first playback start. The clock starts when the VAD speech-end handler runs, so the prior
  ~600ms silence-detection interval is excluded. These values overlap: **do not sum them**.
- Metrics are monotonic-clock measurements for the latest microphone turn, kept only in memory.
  Missing milestones are not zero. Stopped/failed turns may remain partially populated.
  They do not measure physical speaker latency or the typed-chat path.
- Exploratory API trials with the installed `gemma4:12b-mlx` and the app system prompt observed
  first-sentence times of 15.4s with thinking on and 0.6–2.8s with it off. These were a few
  sequential trials with cache/order/load differences, not a controlled performance guarantee.
  A synthetic Japanese WAV was recognized in 1.1–1.2s; short VOICEVOX synthesis took ~0.64s.
  Full real-microphone latency and conversation quality still need user-side evaluation.

Next comparison: repeat identical short conversations in both modes, with warm-up separated,
record first playback rather than total reply duration, then assess a smaller conversational
model only if latency or quality remains unsatisfactory. Do not silently download a model.

Verification for this increment:

- Lint, typecheck, build: pass. Vitest: 105; novel-game: 3; guards: 16; built-preview E2E: 13.
- New E2E cases cover both thinking values through the microphone pipeline using a synthetic
  MediaStream, real browser VAD/MediaRecorder/playback, and mocked ASR/LLM/TTS HTTP responses.
  They also cover text mode persistence, mode locking, and stopping pending transcription.
  These deterministic checks are not evidence of physical microphone or model quality.
- Scoped coverage for `ollama.ts` and `conversationLatency.ts` using the full unit suite:
  statements 93.24%, branches 91.66%, functions 87.5%, lines 96.77%.
- A separate live typed greeting using the installed 12B model and VOICEVOX completed text
  after 7.8s and playback after 11.7s, with mouth motion observed. This is full text/playback
  completion, **not** the voice-path first-audio latency; the 3-second goal is not verified.
- Desktop/mobile capture remained within viewport width. Screenshots are retained outside
  Git under the workspace artifacts root (`latency-settings-2026-09-12`, `latency-live-2026-09-12`).
