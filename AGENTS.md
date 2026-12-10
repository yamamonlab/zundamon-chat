# zundamon-chat Agent Guide

## Canonical Policy

This repository is the dedicated product repo for the zundamon resident AI companion.
It was promoted copy-first from `dev-labs/zundamon-chat`; the original source is retained until a separate cleanup card removes or archives it.

Keep this repo focused on the app and its harness:

- React/Vite/PWA companion UI
- Tauri desktop shell and native integration
- Python Whisper backend
- local service contracts for Ollama, Whisper, and VOICEVOX
- app-specific specs, tests, docs, and assets required to run the companion

Do not commit local runtime artifacts or dependency trees: `node_modules/`, `dist/`, `src-tauri/target/`, Python virtualenvs, local logs, or `.env*` files. Large generated audio/video captures belong in the workspace artifact roots, not this repo. The repo-local runtime artifact policy is `docs/runtime-artifact-policy.md`; enforce changed-file checks with `scripts/ci/check-runtime-artifact-boundaries.mjs`.

Per-project enablement source-of-truth is this `AGENTS.md`.

## DAILY Skills

Use these skill areas every session when working here, selected from the actual code surface:

- `zg-frontend-design` / `react-patterns` / `typescript-patterns` - React 19 + Vite + TypeScript UI and PWA surfaces; evidence: `src/`, `vite.config.ts`, `package.json`
- `python-patterns` / `python-testing` - Whisper backend maintenance; evidence: `backend/main.py`, `backend/requirements.txt`
- `remotion-voicevox` / `apple-silicon-speech-stack` - local Japanese voice and speech pipeline assumptions; evidence: README service contract for Whisper/Ollama/VOICEVOX
- `tdd-workflow` - resident companion state and behavior tests; evidence: `src/**/*.test.ts`
