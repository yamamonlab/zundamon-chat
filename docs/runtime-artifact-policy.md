# Runtime Artifact Policy

`zundamon-chat` is the product repo for the resident companion app. Keep durable app source, tests, specs, service contracts, and small product assets here. Keep generated runtime state outside Git.

## Keep In Git

- React/Vite/Tauri/Python source code and tests.
- Product-required Zundamon UI sprites under `public/images/zundamon/`.
- Tauri application icons under `src-tauri/icons/`.
- Web companion source, scenario JSON, tests, and asset manifests.

## Keep Out Of Git

- Dependency trees and build outputs: `node_modules/`, `dist/`, `coverage/`, `coverage-inventory/`, `.venv/`, `backend/.venv/`, `src-tauri/target/`, `src-tauri/gen/schemas/`.
- Test reports: `.coverage` and `test-results/`.
- Local agent settings such as `.claude/settings.local.json`.
- Local service state for Ollama, Whisper, and VOICEVOX.
- Generated recordings, transcripts, browser captures, screenshots, logs, and temporary caches.
- Rendered temporary backgrounds, generated audio files, and build outputs.
- Local absolute paths to service models, caches, recordings, or transcripts.

Generated media that must be retained belongs in the workspace artifact roots. Only promote a generated asset set into this repo after a separate content-retention decision names the files and reason.

## Guard

Run the changed-files guard before PRs that touch assets, docs, service config, or generated-output paths:

```sh
git diff --name-only origin/main...HEAD | node scripts/ci/check-runtime-artifact-boundaries.mjs
node --test scripts/ci/check-runtime-artifact-boundaries.test.mjs
```

`pnpm test:guards` runs the artifact guard together with the Tauri CSP contract and git-scope checks. Demo capture output is written under the workspace-level `artifacts/zundamon-chat/` root; it is never a repository deliverable by default.
