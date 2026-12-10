# Credits & Licensing Notices

## Voice Synthesis
- **VOICEVOX:ずんだもん**
  - This project connects to a locally running [VOICEVOX](https://voicevox.hiroshiba.jp/) Engine for speech synthesis (default speaker ID: `3`).
  - When publishing videos, streams, or audio generated with VOICEVOX, please follow the official VOICEVOX terms of use and include the required voice credit (e.g., `VOICEVOX:ずんだもん`).

## Character & Visual Assets
- **Zundamon (ずんだもん)** is a character by **SSS LLC / Tohoku Zunko & Zundamon Project (東北ずん子・ずんだもんプロジェクト)**.
  - Official guidelines: https://zunko.jp/guideline.html
  - The character illustrations bundled in `public/images/zundamon/` are custom-generated fan/derivative assets created for this project.
  - The MIT License in `LICENSE` applies to the **source code** of this repository and does **not** grant trademark rights or override the character guidelines of Tohoku Zunko & Zundamon Project or VOICEVOX. Please comply with the official character guidelines when reusing or redistributing visual or audio outputs.

## Local AI & Runtime Dependencies
- **[Ollama](https://ollama.com/)** — Local LLM inference server
- **[mlx-whisper](https://github.com/ml-explore/mlx-examples)** / **[faster-whisper](https://github.com/SYSTRAN/faster-whisper)** — Local speech-to-text backends
- **[Tauri](https://tauri.app/)** — Cross-platform desktop shell
- **React / Vite / TypeScript / FastAPI** — Application framework & API server
