# Design: zundamon-chat

## System Summary

zundamon-chat is a local-first companion app composed of:

- A React/Vite frontend that owns the conversation UI, floating companion, audio capture, streaming response display, and browser integrations.
- A FastAPI Whisper backend that converts microphone audio blobs into Japanese text.
- Local Ollama and VOICEVOX services reached through a shared runtime resolver: Vite proxy paths in browser mode and loopback endpoints in Tauri mode.
- A Tauri v2 shell that adds desktop residency, tray control, macOS floating panel behavior, notifications, and global shortcuts.

## Architecture

```text
React UI
  |-- text input
  |-- manual microphone
  |-- realtime conversation loop
  |-- floating/PiP companion
  |
  |--> Whisper FastAPI /transcribe
  |--> Ollama streaming chat
  |--> VOICEVOX audio synthesis
  |
  +--> Tauri bridge, when running as desktop app
```

The frontend owns orchestration. The Python backend is intentionally narrow: health reporting and transcription. Ollama and VOICEVOX remain external local services.

## Runtime Modes

### Browser/PWA Mode

The app runs from Vite or a built static bundle. It supports keyboard shortcuts, browser notifications, local storage, Document Picture-in-Picture where available, and service worker registration.

Tauri APIs are not imported eagerly. The frontend detects Tauri at runtime and returns no-op behavior in browser mode.

### Tauri Desktop Mode

The app runs inside a Tauri webview. Rust code registers global shortcuts and tray actions. The frontend receives shortcut events through Tauri events and maps them to existing UI actions.

On macOS, the main window is converted to a floating NSPanel-like surface, with accessory activation policy and hidden-on-close behavior.

## Frontend Structure

### Entry and Composition

- `src/main.tsx` mounts the React app.
- `src/App.tsx` composes service hooks, conversation modes, hotkeys, notifications, PiP rendering, and the floating UI.
- `src/App.css` owns the visual treatment.

### Components

- `FloatingContainer` renders the draggable/resizable companion shell.
- `ZundamonCharacter` renders emotion, mouth state, and resident-pet animation state.
- `ChatInput` owns text entry and voice/realtime controls.
- `MessageList` displays conversation history.
- `StatusBar` shows service status and model selection.
- `MiniZundamon` and `ExpandedPanel` support compact and expanded views.

### Hooks

- `useOllama` manages text chat history, streaming generation, emotion parsing, and local storage persistence.
- `useVoiceInput` manages manual microphone recording and Whisper transcription.
- `useRealtimeConversation` manages the full voice conversation state machine.
- `useVoicevox` manages synthesis, playback, and amplitude for non-realtime assistant speech.
- `usePiPWindow` opens/closes Document Picture-in-Picture.
- `useHotkey` maps browser keyboard shortcuts to app actions.
- `useTauriBridge` isolates dynamic Tauri imports, notifications, global shortcut events, autostart, and window controls.
- `useFloatingPosition` tracks companion position.
- `usePetAnimationState` derives resident-pet body animation state from app signals without mixing it with assistant emotion.

## Conversation Pipelines

### Text Chat Pipeline

```text
User text
  -> useOllama.sendMessage
  -> append user message and empty assistant message
  -> streamChat(...)
  -> parse leading emotion tag
  -> strip emotion tag from displayed content
  -> persist trimmed history to localStorage
  -> App triggers speak(...) after assistant message completes
```

The text pipeline waits for the full assistant message before calling the non-realtime speech path.

### Manual Voice Pipeline

```text
Mic toggle on
  -> MediaRecorder starts
Mic toggle off
  -> audio blob
  -> Whisper /transcribe
  -> transcript
  -> useOllama.sendMessage
  -> assistant response
  -> VOICEVOX speech
```

Manual voice mode can set conversation mode so the microphone restarts after assistant speech.

### Realtime Conversation Pipeline

```text
start()
  -> getUserMedia
  -> create VoiceActivityDetector
  -> state: listening
  -> speechStart
  -> MediaRecorder starts
  -> speechEnd or max-recording timeout
  -> state: transcribing
  -> Whisper /transcribe
  -> state: generating
  -> Ollama token stream
  -> sentence chunker
  -> VOICEVOX synthesis promises
  -> AudioPlaybackQueue
  -> state: speaking
  -> queue empty
  -> state: listening
```

The realtime pipeline is a state machine coordinated by refs to avoid stale React closures during long-running audio work. Stop behavior clears timers, VAD, media recorder, media tracks, queue, amplitude, and visibility listeners.

## State Model

### Conversation State

`ConversationState` is one of:

- `idle`: no realtime session is active.
- `listening`: microphone and VAD are active.
- `transcribing`: a speech segment is being sent to Whisper.
- `generating`: Ollama response streaming is active.
- `speaking`: synthesized audio is playing or queued.

### Message Model

`ChatMessage` contains:

- `id`
- `role`
- `content`
- `timestamp`
- optional `emotion`

### Emotion Model

Supported UI emotions are:

- `normal`
- `happy`
- `excited`
- `angry`
- `surprised`
- `thinking`
- `sad`
- `smug`

The Zundamon system prompt currently asks the model for a narrower subset. The parser accepts the broader UI set and falls back to `normal`.

### Pet Animation State Model

`PetAnimationState` is separate from emotion. It describes what the resident companion is doing, not how the assistant feels.

Supported pet animation states are:

- `idle`
- `waiting`
- `listening`
- `thinking`
- `speaking`
- `running`
- `review`
- `failed`
- `waving`
- `jumping`
- `dragging`
- `minimized`

The derivation priority is:

```text
failed
  -> dragging
  -> speaking
  -> listening
  -> thinking
  -> waiting
  -> running
  -> review
  -> waving / jumping
  -> minimized
  -> idle
```

The default renderer uses the generated Zundamon atlas with deterministic state rows and eight frame slots. The existing emotion PNG renderer remains an explicit fallback for compatibility and asset troubleshooting.

`speaking` is a body animation state only. Mouth opening remains controlled by audio amplitude.

## Backend Design

### FastAPI App

`backend/main.py` exposes:

- `GET /health`: returns status, configured backend, resolved backend, model, and MLX model metadata. Explicit MLX unavailability or missing faster-whisper returns HTTP 503 with degraded status and `resolved_backend=unavailable`; auto mode reports the resolved faster-whisper fallback only when it is available.
- `POST /transcribe`: accepts an allowlisted audio extension/MIME pair up to 5 MiB, rejects empty/oversized/unsupported uploads with 400/413/415, rejects untrusted Origins, bounds the raw ASGI body including multipart overhead, admits at most four concurrent inference requests (otherwise 429 before multipart parsing), writes to a normalized temporary suffix, deletes the temporary file on success or failure, and returns `{ "text": "..." }` or a clear 503 when the backend is unavailable.

### Backend Selection

The backend selection logic is:

```text
WHISPER_BACKEND != auto
  -> use explicit backend
else Darwin + arm64/aarch64 + mlx_whisper installed
  -> mlx-whisper
else
  -> faster-whisper
```

### Configuration

The backend reads:

- `WHISPER_BACKEND`
- `WHISPER_MODEL`
- `WHISPER_MLX_MODEL`
- `WHISPER_LANGUAGE`
- `WHISPER_BEAM_SIZE`
- `WHISPER_VAD_FILTER`
- `WHISPER_MAX_CONCURRENCY` (clamped to 1–4; excess requests receive HTTP 429)

Invalid integer environment values fall back to defaults.

## Local Service Integration

### Ollama

The frontend calls Ollama through `resolveServiceBase('ollama')`: browser mode uses `/api/ollama` through the Vite proxy, while Tauri mode uses `http://127.0.0.1:11434`. Tauri operators start Ollama with `make ollama-tauri`, which sets `OLLAMA_ORIGINS` for `tauri.localhost`, `tauri://localhost`, and local browser development origins. Model mode maps to:

- `speed`: `gemma4:e2b-it-qat`
- `accuracy`: `gemma4:e4b-it-qat`
- `quality`: `gemma4:12b-it-qat`

### VOICEVOX

The frontend calls VOICEVOX through `resolveServiceBase('voicevox')`: browser mode uses `/api/voicevox`, while Tauri mode uses `http://127.0.0.1:50021`, and uses speaker ID `3`.

Realtime mode synthesizes completed sentence chunks while generation continues. Non-realtime mode speaks a completed assistant response.

### Whisper

The frontend shares `WHISPER_CONFIG` for `/transcribe` and `/health` paths and resolves browser `/api/whisper` versus Tauri `http://127.0.0.1:5100`. The backend handles backend-specific transcription details and returns plain text.

## Desktop Shell Design

### Rust Responsibilities

`src-tauri/src/lib.rs` owns:

- Tauri builder setup.
- Plugin registration.
- Global shortcut registration.
- Tray menu setup.
- macOS floating panel conversion.
- show/hide/toggle window behavior.
- hidden-on-close handling.

### Frontend Bridge Responsibilities

`src/hooks/useTauriBridge.ts` owns:

- Runtime Tauri detection.
- Dynamic imports of Tauri APIs.
- Web no-op behavior.
- Event listener registration for global shortcut payloads.
- Notification fallback.

This split keeps browser builds from depending on desktop APIs at runtime.

## Error Handling

- Missing Whisper backend blocks manual microphone submission with a user-facing alert.
- Microphone permission failure shows a user-facing alert for realtime mode.
- Whisper transcription failure in realtime mode returns to listening.
- Too-short transcription returns to listening without sending a message.
- Individual VOICEVOX synthesis errors are logged and skipped.
- Ollama streaming errors update the assistant message with a user-visible error.
- Tauri dynamic import failures are caught and degraded to browser behavior where possible.

## Security and Privacy Considerations

- No secrets are required in the default runtime.
- Audio is sent only to local backend services in the default configuration.
- Temporary backend audio files are deleted after transcription.
- Tauri private macOS APIs are enabled for desktop window behavior, so this should remain explicit in desktop release notes.
- CORS is limited to the local browser/Tauri origins and only permits GET/POST with the upload content type.
- The Tauri CSP is explicit: local IPC and required loopback service ports are allowlisted, media/blob/assets are scoped, and wildcard/`unsafe-eval` sources are absent.
- Release Uvicorn arguments omit `--reload`; the same no-reload command is used in development so Tauri exit cleanup cannot leave a reloader descendant. Release bundles require an external `make whisper` service, and Tauri Ollama access requires stopping any existing daemon before the `make ollama-tauri` CORS contract is started.
- User-provided chat text is sent to the configured local Ollama endpoint.

## Testing Strategy

### Build Verification

- Run `pnpm build` for TypeScript and Vite build validation.
- Run backend startup or `/health` smoke checks when Python dependencies are available.
- Run Tauri build checks separately because they require Rust/Tauri toolchain and platform specifics.
- Run `pnpm test:coverage` and require at least 80% across the documented critical source scope.

### Behavior Verification

- Verify text chat against a running Ollama service.
- Verify manual microphone transcription against running Whisper backend.
- Verify VOICEVOX speech against running VOICEVOX Engine.
- Verify realtime state loop with a local microphone.
- Verify browser/PWA mode without Tauri APIs.
- Verify Tauri global shortcuts and tray behavior in desktop mode.
- Run deterministic Playwright smoke with browser-level local service routes; do not treat that as proof of live Ollama/Whisper/VOICEVOX connectivity.

## Design Risks

- The realtime loop depends on browser media APIs and timing-sensitive VAD behavior.
- Service availability is external to the frontend, so health status must remain visible.
- Model names are local-environment assumptions and can drift from installed Ollama models.
- Desktop floating behavior is macOS-specific and uses private API settings.
- Audio synthesis latency can affect perceived realtime responsiveness.
