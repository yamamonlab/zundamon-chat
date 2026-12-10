# Implementation Plan: zundamon-chat

## Current Implementation Status

The repository already contains a functional MVP for browser/PWA and Tauri desktop operation. This task list captures the implemented baseline and the remaining hardening work needed to keep the system production-ready.

## Phase 1: Baseline Local Companion

- [x] Create React + Vite + TypeScript application shell.
- [x] Define shared message, emotion, service status, and model mode types.
- [x] Add Zundamon system prompt and Ollama/VOICEVOX configuration.
- [x] Implement text chat input and message list.
- [x] Implement Ollama streaming chat service.
- [x] Parse leading emotion tags and hide them from displayed content.
- [x] Persist recent conversation history in local storage.

## Phase 2: Voice Input and Local Speech Stack

- [x] Implement FastAPI Whisper backend.
- [x] Add `/health` endpoint with backend metadata.
- [x] Add `/transcribe` endpoint for uploaded audio.
- [x] Support `mlx-whisper` and `faster-whisper`.
- [x] Add backend auto-selection for Apple Silicon.
- [x] Add environment variables for Whisper backend configuration.
- [x] Implement frontend speech recognition service for backend transcription.
- [x] Implement manual microphone recording flow.
- [x] Block manual microphone flow when Whisper backend is unavailable.

## Phase 3: VOICEVOX Speech and Character Feedback

- [x] Implement VOICEVOX synthesis service.
- [x] Add audio playback and amplitude analysis.
- [x] Add Zundamon character component with emotion assets.
- [x] Drive mouth state from audio amplitude.
- [x] Speak completed assistant responses in manual/text mode.
- [x] Add Japanese sentence chunker for realtime speech synthesis.
- [x] Add queued audio playback for ordered sentence speech.

## Phase 4: Realtime Conversation

- [x] Implement local VAD service.
- [x] Add realtime conversation state machine.
- [x] Start recording on VAD speech start.
- [x] Stop and transcribe recording on VAD speech end.
- [x] Add maximum recording duration safety timeout.
- [x] Ignore too-short transcription results.
- [x] Stream Ollama output while building assistant message.
- [x] Synthesize completed sentence chunks while generation continues.
- [x] Resume listening after speech queue drains.
- [x] Clean up VAD, media tracks, timers, listeners, and playback on stop.

## Phase 5: Floating UI, PWA, and Browser Integrations

- [x] Add floating companion container.
- [x] Add draggable position handling.
- [x] Add compact and expanded companion views.
- [x] Add service status bar and model toggle.
- [x] Add browser hotkeys for microphone, realtime mode, and PiP.
- [x] Add Document Picture-in-Picture support.
- [x] Add PWA service worker registration.
- [x] Add notification permission request and periodic greetings.

## Phase 6: Tauri Desktop Residency

- [x] Add Tauri v2 project configuration.
- [x] Add desktop window configuration for transparent companion window.
- [x] Add Rust tray menu with show, hide, and quit.
- [x] Add hidden-on-close behavior.
- [x] Add global shortcut plugin and shortcut mapping.
- [x] Add macOS floating panel behavior.
- [x] Add frontend Tauri bridge with dynamic imports.
- [x] Add desktop notification fallback path.

## Phase 7: Documentation

- [x] Maintain README with vision, setup, architecture, commands, and runtime behavior.
- [x] Add Kiro requirements spec.
- [x] Add Kiro design spec.
- [x] Add Kiro implementation task plan.
- [x] Document the rule that README and Kiro specs must stay synchronized when runtime behavior changes.
- [ ] Apply the synchronization rule on every future feature, service, command, or model change.

## Phase 8: Resident Companion Experience

- [x] Add `PetAnimationState` type for hatch-pet-style resident companion behavior.
- [x] Add a pet animation state derivation layer.
- [x] Keep `derivePetAnimationState` as a pure function for future unit tests.
- [x] Keep emotion and pet animation state separate.
- [x] Pass pet animation state into Zundamon display components.
- [x] Preserve amplitude-driven mouth sync while adding `speaking` as a body animation state.
- [x] Express initial resident-pet state differences with CSS animation over existing PNG assets.
- [x] Add a development-only debug overlay for pet state, emotion, voice playback, realtime state, services, minimized, and dragging state.
- [x] Introduce Vitest for pure TypeScript unit tests.
- [x] Add unit tests for `derivePetAnimationState` priority and emotion separation.
- [ ] Add React component tests in a later DOM-focused test task.
- [ ] Add a hatch-pet-compatible sprite renderer after the state contract stabilizes.

### Phase 8.1: PetAnimationState Unit Test Foundation

- [x] Add `vitest` as a dev dependency.
- [x] Add `pnpm test` and `pnpm test:watch` scripts.
- [x] Test that `failed` is always highest priority.
- [x] Test `failed` over `dragging`.
- [x] Test `dragging` over `speaking`.
- [x] Test `speaking` over `listening`.
- [x] Test `listening` over `thinking`.
- [x] Test `thinking` over `waiting`.
- [x] Test `waiting` / `running` / `review` / `idle` fallback order.
- [x] Test current `minimized` behavior.
- [x] Test that emotion does not affect pet-state derivation.

### Manual Resident Companion Verification Checklist

- [ ] Startup: pet state settles to `waiting` or `idle`, emotion remains independent.
- [ ] Microphone standby: realtime listening maps to `listening`.
- [ ] User speech: VAD activity does not override failed/dragging priority.
- [ ] Whisper processing: transcription maps to `waiting`.
- [ ] Ollama response: generation maps to `thinking`.
- [ ] VOICEVOX playback: voice playback shows `speaking` while mouth remains amplitude-driven.
- [ ] Dragging: dragging maps to `dragging` unless a service failure forces `failed`.
- [ ] Minimized: minimized mode maps to `minimized` unless a higher-priority state applies.
- [ ] Ollama stopped: pet state is `failed`.
- [ ] Whisper stopped: pet state is `failed`.
- [ ] VOICEVOX stopped: pet state is `failed`.
- [ ] After response completion: pet state returns to `listening`, `waiting`, or `idle` according to mode.
- [ ] Notification/greeting: future greeting hook can map to `waving` without changing emotion.
- [ ] Success event: future success hook can map to `jumping` without changing mouth sync.

## Phase 9: Release Hardening

- [x] Add ESLint, TypeScript, Vitest coverage, backend, Rust, guard, and E2E scripts.
- [x] Upgrade Vite/Vitest to audited versions and add a frozen-lockfile CI gate.
- [x] Add critical source coverage thresholds of at least 80%.
- [x] Add backend upload validation, bounded reads, cleanup tests, and MLX fallback dispatch coverage.
- [x] Enforce ASGI request-size limits, Origin allowlist rejection, and bounded inference concurrency.
- [x] Add single-flight Whisper model initialization and degraded health reporting for explicit MLX unavailability.
- [x] Resolve browser proxy versus Tauri loopback endpoints for Ollama, VOICEVOX, and Whisper.
- [x] Add the `make ollama-tauri` CORS launch contract and Tauri readiness guidance.
- [x] Keep release Tauri bundles external to Python/Whisper and reap any development child process on exit.
- [x] Add explicit Tauri CSP and no-reload Uvicorn arguments for safe child-process cleanup.
- [x] Add deterministic Playwright smoke and fixed-version demo capture without runtime installs.
- [x] Add least-privilege CI for frontend, backend, Rust, artifact guards, audit, and E2E.
- [x] Synchronize README, development status, Makefile, and this spec with QAT model names and verification boundaries.
- [x] Add release checklist and runtime artifact handling notes.
- [x] Add full-source coverage inventory without thresholds and guard `.coverage`/`test-results/` artifacts.

### Manual verification still required

- [ ] Verify Ollama, Whisper, and VOICEVOX together on a configured local machine.
- [ ] Verify Tauri tray, global shortcuts, hidden-on-close, microphone permission, and realtime audio on macOS.
- [ ] Confirm installed Ollama model tags match all documented QAT defaults.

## Hardening Backlog

- [x] Add frontend unit tests for sentence chunking and model mode persistence; emotion parsing and message validation remain covered indirectly by the existing chat path.
- [ ] Add hook-level tests around realtime state transitions using mocked media, Whisper, Ollama, and VOICEVOX services.
- [x] Add backend contract tests for backend selection fallback, empty/oversized/unsupported uploads, and temporary file cleanup.
- [ ] Add an integration smoke script that checks Whisper `/health`, Ollama health, and VOICEVOX availability.
- [x] Add Playwright coverage for text chat, service status rendering, model toggle, and skin toggle.
- [x] Add Tauri smoke verification notes for global shortcuts, tray menu, and hidden-on-close behavior.
- [x] Add a user-visible degraded state when VOICEVOX is disconnected but text chat remains usable.
- [ ] Confirm installed Ollama model names match the documented QAT defaults (manual environment check).
- [x] Review CSP strategy before desktop release; the Tauri config now has an explicit scoped CSP.
- [x] Add release checklist for browser/PWA and desktop packaging.

## Verification Commands

Run these before opening a pull request:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm test:coverage:inventory
pnpm test:backend
pnpm test:rust
pnpm test:guards
pnpm test:e2e
pnpm build
pnpm audit --audit-level moderate
```

When local services are available:

```bash
make dev-all
curl -s http://127.0.0.1:5100/health
```

For desktop packaging checks:

```bash
pnpm tauri:build
```

## Open Questions

- Should the app keep the three Gemma4 QAT tags as fixed defaults, or should model discovery become the source of truth?
- Should VOICEVOX disconnection be represented as a non-blocking text-only mode in the main UI?
- Should the realtime mode expose VAD threshold tuning to users, or keep it internal?
- Should desktop autostart become a visible setting in the UI?
