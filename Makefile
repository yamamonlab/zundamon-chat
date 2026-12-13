.PHONY: dev whisper frontend dev-all ollama-tauri tauri tauri-dev setup-whisper lint typecheck test coverage coverage-inventory backend-test guards e2e audit check

PYTHON ?= python3
OLLAMA_TAURI_ORIGINS ?= http://tauri.localhost,tauri://localhost,http://localhost:5173,http://127.0.0.1:5173

setup-whisper:
	$(PYTHON) -m venv backend/.venv
	backend/.venv/bin/pip install -r backend/requirements.txt

# Whisper transcription backend (port 5100)
whisper:
	cd backend && .venv/bin/uvicorn main:app --host 127.0.0.1 --port 5100

# Vite dev server (port 5173)
frontend:
	pnpm dev

# Ollama for Tauri direct loopback requests (port 11434)
ollama-tauri:
	@echo "Starting Ollama with Tauri CORS origins..."
	OLLAMA_ORIGINS="$(OLLAMA_TAURI_ORIGINS)" ollama serve

# Full dev mode: whisper + frontend
dev-all:
	@echo "Starting zundamon-chat..."
	@echo "  Whisper backend: http://localhost:5100"
	@echo "  Frontend:        http://localhost:5173"
	@echo ""
	@echo "Prerequisites:"
	@echo "  - Ollama running (gemma4:e2b-it-qat / gemma4:e4b-it-qat / gemma4:12b-it-qat)"
	@echo "  - VOICEVOX running (optional, for voice)"
	@make -j2 whisper frontend

# Tauri desktop app only (requires `make ollama-tauri` and `make whisper` in another terminal)
tauri:
	pnpm tauri:dev

# Full Tauri dev mode: whisper + tauri
tauri-dev:
	@echo "Starting zundamon-chat (Tauri desktop)..."
	@echo "  Whisper backend: http://localhost:5100"
	@echo "  Tauri app:       native window"
	@echo ""
	@echo "Prerequisites:"
	@echo "  - Ollama: make ollama-tauri (run in another terminal for Tauri CORS)"
	@echo "  - Ollama running (gemma4:e2b-it-qat / gemma4:e4b-it-qat / gemma4:12b-it-qat)"
	@echo "  - VOICEVOX running (optional, for voice)"
	@make -j2 whisper tauri

lint:
	pnpm lint

typecheck:
	pnpm typecheck

test:
	pnpm test

coverage:
	pnpm test:coverage

coverage-inventory:
	pnpm test:coverage:inventory

backend-test:
	pnpm test:backend

guards:
	pnpm test:guards

e2e:
	pnpm test:e2e

audit:
	pnpm audit --audit-level moderate

check: lint typecheck test coverage coverage-inventory backend-test guards audit
