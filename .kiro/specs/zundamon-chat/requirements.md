# Requirements: zundamon-chat

## Overview

zundamon-chat is a local-first Zundamon AI companion that keeps a floating character available on the user's screen, accepts text or microphone input, streams responses from Ollama, speaks through VOICEVOX, and can run either as a browser/PWA app or a Tauri desktop resident app.

The system prioritizes immediacy, privacy, and companion-like presence. Cloud APIs are not part of the core runtime path.

## Product Goals

- Keep Zundamon available as a compact floating companion while the user works.
- Support low-friction text chat, manual voice input, and continuous realtime voice conversation.
- Run the core AI, speech recognition, and speech synthesis stack locally.
- Represent assistant emotion through Zundamon facial states and lip sync.
- Provide browser/PWA and desktop-resident operation without splitting product behavior.

## Personas

### Primary User: Local AI Companion User

The user wants a friendly AI companion that can be consulted while coding, browsing, or doing daily work. They value privacy and quick voice interaction more than remote account sync.

### Secondary User: Developer/Operator

The developer needs predictable local services, clear service health, and simple commands for running the frontend, Whisper backend, and desktop shell.

## Functional Requirements

### Text Chat

1. The system shall allow the user to submit text messages from the main chat input.
2. The system shall stream assistant responses from Ollama token by token.
3. The system shall store recent chat history in browser local storage.
4. The system shall cap persisted chat history to avoid unbounded local storage growth.
5. The system shall display assistant responses without internal emotion tags.

### Manual Voice Input

1. The system shall allow the user to toggle microphone recording manually.
2. The system shall send recorded audio to the local Whisper backend for transcription.
3. The system shall submit non-empty transcription results to the chat pipeline.
4. The system shall prevent voice capture when the Whisper backend is unavailable.
5. The system shall surface a user-facing browser alert when microphone or backend prerequisites are missing.

### Realtime Conversation

1. The system shall support a continuous conversation mode with states: `idle`, `listening`, `transcribing`, `generating`, and `speaking`.
2. The system shall use local VAD to detect speech start and speech end.
3. The system shall record audio only during detected speech segments.
4. The system shall force-end a speech segment after 30 seconds to avoid unbounded recording.
5. The system shall ignore transcription results shorter than the minimum useful length.
6. The system shall resume listening automatically after the assistant finishes speaking.
7. The system shall stop microphone, VAD, timers, playback, and event listeners when realtime mode is stopped.

### LLM Response Generation

1. The system shall call Ollama through the Vite proxy path `/api/ollama` in browser/PWA mode; Tauri production shall call `http://127.0.0.1:11434` directly and require any existing Ollama daemon to be stopped before restarting it with `OLLAMA_ORIGINS=http://tauri.localhost,tauri://localhost,http://localhost:5173,http://127.0.0.1:5173` via `make ollama-tauri`.
2. The system shall support speed, accuracy, and quality model modes mapped to the local Gemma4 QAT models `gemma4:e2b-it-qat`, `gemma4:e4b-it-qat`, and `gemma4:12b-it-qat`.
3. The system shall persist the selected model mode in local storage.
4. The system shall include a Zundamon system prompt that requests concise answers and an emotion tag.
5. The system shall parse valid assistant emotion tags and default to `normal` for invalid or missing values.

### Speech Synthesis and Lip Sync

1. The system shall synthesize assistant speech through the local VOICEVOX Engine when available.
2. The system shall use speaker ID `3` for Zundamon.
3. The system shall split streamed assistant text into Japanese sentence chunks before synthesis.
4. The system shall enqueue synthesized audio so speech plays in sentence order.
5. The system shall analyze playback amplitude and drive mouth-open state from audio energy.
6. The system shall continue text output even when individual speech synthesis chunks fail.

### Character and Emotion UI

1. The system shall display Zundamon with visual states for supported emotions.
2. The system shall support at least `normal`, `happy`, `excited`, `angry`, `surprised`, `thinking`, `sad`, and `smug` asset states.
3. The system shall synchronize mouth state with assistant audio amplitude.
4. The system shall show service and conversation state in the floating UI.
5. The system shall maintain a separate `PetAnimationState` contract for resident companion body behavior.
6. The system shall not mix emotion state with pet animation state.
7. The system shall support `idle`, `waiting`, `listening`, `thinking`, `speaking`, `running`, `review`, `failed`, `waving`, `jumping`, `dragging`, and `minimized` pet animation states.
8. The system shall derive pet animation state from conversation state, audio state, service connectivity, drag state, and minimized state.
9. The system shall keep mouth sync as an amplitude-driven layer even when `PetAnimationState` is `speaking`.
10. The system shall express resident-pet state differences with deterministic atlas rows and retain the existing PNG renderer as an explicit fallback.

### Floating, PWA, and PiP Behavior

1. The system shall render the companion inside a draggable floating container.
2. The system shall support minimize and expanded modes.
3. The system shall support browser Document Picture-in-Picture when available.
4. The system shall disable PiP toggling during realtime conversation where appropriate.
5. The system shall register service worker behavior for PWA usage.

### Tauri Desktop Behavior

1. The system shall run as a Tauri v2 desktop app.
2. The system shall provide a tray menu with show, hide, and quit actions.
3. On macOS, the system shall support a floating panel-style window.
4. The system shall hide the window instead of quitting on close request.
5. The system shall expose global shortcuts for window toggle, microphone toggle, and realtime toggle.
6. The frontend shall degrade gracefully when Tauri APIs are unavailable in the browser.

### Notifications

1. The system shall request notification permission on startup.
2. The system shall send periodic Zundamon greetings.
3. The system shall use Tauri notifications in desktop mode and browser notifications in web mode.

### Whisper Backend

1. The system shall provide a FastAPI backend with `/health` and `/transcribe` endpoints.
2. The system shall choose `mlx-whisper` automatically on Apple Silicon when available.
3. The system shall fall back to `faster-whisper` outside the MLX path.
4. The system shall accept runtime configuration through environment variables.
5. The system shall delete temporary audio files after transcription.
6. The system shall reject empty uploads with HTTP 400, uploads over 5 MiB with HTTP 413, and unsupported extension/MIME combinations with HTTP 415.
7. The system shall read at most 5 MiB plus one byte from an upload and use a normalized allowlisted suffix for temporary files.
8. The system shall allow CORS only from the local browser/Tauri origins required by the app, with GET/POST and `content-type` headers.
9. The system shall reject untrusted `Origin` headers on transcription POST requests and allow missing Origin for local CLI/service checks.
10. The system shall cap the raw ASGI request body, including multipart overhead, before buffering chunked uploads.
11. The system shall bound concurrent transcription inference work to at most four active requests, return HTTP 429 before multipart parsing when admission is full, and report unavailable MLX or faster-whisper backends as degraded health rather than healthy readiness.

## Non-Functional Requirements

### Privacy

- The core runtime shall not require cloud AI, speech recognition, or speech synthesis APIs.
- Audio and chat data shall stay local unless the user deliberately changes service endpoints.

### Responsiveness

- LLM responses shall stream incrementally.
- Speech synthesis in realtime mode shall start from completed sentence chunks instead of waiting for the full response.
- VAD energy updates shall be throttled to avoid excessive React state churn.

### Reliability

- Long-running audio loops shall clean up media tracks, timers, event listeners, and playback queues on stop.
- Backend health checks shall run periodically and update service status.
- Unsupported browser features shall fail with clear degraded behavior rather than crashing the app.

### Portability

- Browser/PWA mode shall work without Tauri APIs.
- Tauri-specific behavior shall be isolated behind a frontend bridge and Rust shell.
- Whisper backend choice shall be configurable for Apple Silicon and non-Apple-Silicon machines.

## Constraints

- Primary frontend stack: React, TypeScript, Vite.
- Desktop shell: Tauri v2.
- Local LLM endpoint: Ollama.
- Speech recognition backend: FastAPI + MLX Whisper or faster-whisper.
- Speech synthesis endpoint: VOICEVOX Engine.
- No hardcoded secrets.
- No remote service dependency in the default product path.

## Out of Scope

- Multi-user cloud accounts.
- Remote conversation sync.
- Exporting complete conversation audio/video artifacts.
- Hosted speech recognition or hosted LLM by default.
- Full plugin marketplace behavior.

## Acceptance Criteria

- `pnpm build` succeeds for the frontend.
- `make dev-all` starts the local development stack documented in the README.
- `make ollama-tauri` starts Ollama with the CORS origins required by the Tauri direct loopback contract.
- `/health` on the Whisper backend returns status and resolved backend metadata.
- Text chat streams a response when Ollama is running.
- Manual microphone flow transcribes speech and sends the result to the assistant.
- Realtime mode cycles through listen, transcribe, generate, speak, and listen again.
- Pet animation state remains separate from emotion and can be passed to character display components.
- VOICEVOX unavailability does not prevent text response display.
- Browser mode does not attempt to call Tauri APIs directly.
- Tauri mode registers tray behavior and global shortcuts.
- Release Tauri configuration has an explicit CSP without wildcard or `unsafe-eval` sources and does not enable Uvicorn `--reload`.
- Release Tauri bundles do not include Python or Whisper; voice input requires an externally started `make whisper` service.
- Browser service calls retain Vite proxy paths while Tauri production calls use the documented loopback endpoints.
- Tauri readiness guidance identifies stopping any existing Ollama daemon before `make ollama-tauri` when Ollama is unavailable or switching CORS mode.
- Automated checks include frontend lint/typecheck/unit coverage, backend contract tests, Rust checks, artifact guards, and deterministic browser smoke.
