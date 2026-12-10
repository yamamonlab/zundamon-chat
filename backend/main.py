"""Minimal Whisper transcription server for zundamon-chat."""

from __future__ import annotations

import asyncio
import os
import platform
import tempfile
import threading
from pathlib import Path
from typing import Any, Optional, Protocol, Union, runtime_checkable

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, PlainTextResponse

try:
    from faster_whisper import WhisperModel
except ModuleNotFoundError:  # pragma: no cover
    WhisperModel = None  # type: ignore[assignment,misc]


@runtime_checkable
class WhisperBackend(Protocol):
    """Whisper 推論バックエンドの共通インターフェース。"""

    def transcribe(self, audio: Union[str, Path], **kwargs: Any) -> Any: ...


class BackendUnavailableError(RuntimeError):
    """Expected local dependency/configuration failure safe to map to HTTP 503."""


def _parse_bool_env(key: str, default: str = "true") -> bool:
    return os.getenv(key, default).strip().lower() in {"1", "true", "yes", "on"}


def _parse_int_env(key: str, default: int) -> int:
    try:
        return int(os.getenv(key, str(default)))
    except ValueError:
        return default


WHISPER_BACKEND: str = os.getenv("WHISPER_BACKEND", "auto")
MODEL_SIZE: str = os.getenv("WHISPER_MODEL", "small")
MLX_MODEL: str = os.getenv("WHISPER_MLX_MODEL", "mlx-community/whisper-large-v3-turbo")
LANGUAGE: str = os.getenv("WHISPER_LANGUAGE", "ja")
BEAM_SIZE: int = _parse_int_env("WHISPER_BEAM_SIZE", 4)
VAD_FILTER: bool = _parse_bool_env("WHISPER_VAD_FILTER", "true")
NO_SPEECH_THRESHOLD: float = 0.6
MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024
# Keep enough room for multipart headers and the form field while still rejecting
# oversized chunked requests before Starlette buffers the complete body.
MULTIPART_OVERHEAD_BYTES: int = 256 * 1024
MAX_REQUEST_BYTES: int = MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES
MAX_INFERENCE_CONCURRENCY_LIMIT: int = 4


def _resolve_max_inference_concurrency() -> int:
    return min(
        MAX_INFERENCE_CONCURRENCY_LIMIT,
        max(1, _parse_int_env("WHISPER_MAX_CONCURRENCY", 1)),
    )


MAX_INFERENCE_CONCURRENCY: int = _resolve_max_inference_concurrency()
ALLOWED_ORIGINS = frozenset(
    {
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://tauri.localhost",
        "tauri://localhost",
    }
)
ALLOWED_AUDIO_TYPES: dict[str, set[str]] = {
    ".flac": {"audio/flac", "audio/x-flac"},
    ".m4a": {"audio/mp4", "audio/x-m4a"},
    ".mp3": {"audio/mpeg"},
    ".mp4": {"audio/mp4"},
    ".oga": {"audio/ogg"},
    ".ogg": {"audio/ogg"},
    ".wav": {"audio/wav", "audio/x-wav"},
    ".webm": {"audio/webm", "video/webm"},
}

app = FastAPI(title="zundamon-whisper")


async def _send_upload_too_large(scope: dict[str, Any], receive: Any, send: Any) -> None:
    response = JSONResponse(
        {"detail": "Audio upload request is too large"},
        status_code=413,
    )
    await response(scope, receive, send)


class _RequestTooLarge(Exception):
    """Internal signal used to stop reading a chunked upload immediately."""


class UploadSizeLimitMiddleware:
    """Replay a bounded request body so multipart parsing never sees oversized data."""

    def __init__(self, application: Any) -> None:
        self.application = application

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http" or scope.get("method") != "POST" or scope.get("path") != "/transcribe":
            await self.application(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length is not None:
            try:
                declared_length = int(content_length)
            except ValueError:
                declared_length = 0
            if declared_length > MAX_REQUEST_BYTES:
                await _send_upload_too_large(scope, receive, send)
                return

        try:
            messages: list[dict[str, Any]] = []
            total_bytes = 0
            while True:
                message = await receive()
                messages.append(message)
                if message.get("type") == "http.request":
                    total_bytes += len(message.get("body", b""))
                    if total_bytes > MAX_REQUEST_BYTES:
                        raise _RequestTooLarge
                    if not message.get("more_body", False):
                        break
                elif message.get("type") == "http.disconnect":
                    break

            message_index = 0

            async def replay_receive() -> dict[str, Any]:
                nonlocal message_index
                if message_index >= len(messages):
                    return {"type": "http.request", "body": b"", "more_body": False}
                message = messages[message_index]
                message_index += 1
                return message

            await self.application(scope, replay_receive, send)
        except _RequestTooLarge:
            await _send_upload_too_large(scope, receive, send)


class TranscribeAdmissionMiddleware:
    """Reject excess transcription requests before parsing or temp-file creation."""

    def __init__(self, application: Any) -> None:
        self.application = application

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        is_transcription = (
            scope.get("type") == "http"
            and scope.get("method") == "POST"
            and scope.get("path") == "/transcribe"
        )
        if not is_transcription or not _request_slots.acquire(blocking=False):
            if is_transcription:
                response = JSONResponse(
                    {"detail": "Too many transcription requests"},
                    status_code=429,
                )
                await response(scope, receive, send)
                return
            await self.application(scope, receive, send)
            return

        try:
            await self.application(scope, receive, send)
        finally:
            _request_slots.release()


app.add_middleware(UploadSizeLimitMiddleware)
app.add_middleware(TranscribeAdmissionMiddleware)


@app.middleware("http")
async def reject_untrusted_origin(request: Request, call_next: Any) -> Any:
    origin = request.headers.get("origin")
    if request.method == "POST" and origin is not None and origin not in ALLOWED_ORIGINS:
        return PlainTextResponse("Origin is not allowed", status_code=403)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=list(ALLOWED_ORIGINS),
    allow_methods=["GET", "POST"],
    allow_headers=["content-type"],
)

_model: Optional[WhisperBackend] = None
_resolved_backend: Optional[str] = None
_mlx_whisper: Optional[WhisperBackend] = None
_mlx_import_error: Optional[str] = None
_request_slots = threading.BoundedSemaphore(MAX_INFERENCE_CONCURRENCY)
_model_initialization_lock = threading.Lock()


def _load_mlx_whisper() -> Optional[WhisperBackend]:
    """MLX can fail at import time when Metal is unavailable, so import lazily."""
    global _mlx_whisper, _mlx_import_error
    if _mlx_whisper is not None:
        return _mlx_whisper
    if _mlx_import_error is not None:
        return None

    try:
        import mlx_whisper  # type: ignore[import-not-found]
    except Exception as error:  # pragma: no cover - depends on local Metal/runtime state
        _mlx_import_error = str(error)
        return None

    _mlx_whisper = mlx_whisper  # type: ignore[assignment]
    return _mlx_whisper


def _should_prefer_mlx() -> bool:
    if platform.system() != "Darwin":
        return False
    return platform.machine().lower() in {"arm64", "aarch64"}


def get_backend() -> str:
    if WHISPER_BACKEND != "auto":
        return WHISPER_BACKEND
    if _should_prefer_mlx():
        return "mlx-whisper"
    return "faster-whisper"


def _resolve_backend_name() -> str:
    """Resolve auto mode without loading the expensive faster-whisper model."""
    global _resolved_backend
    if _resolved_backend is not None:
        return _resolved_backend

    backend = get_backend()
    if backend == "mlx-whisper":
        if _load_mlx_whisper() is not None:
            _resolved_backend = "mlx-whisper"
        elif WHISPER_BACKEND == "auto":
            _resolved_backend = "faster-whisper"
        else:
            _resolved_backend = "unavailable"
    else:
        _resolved_backend = backend
    return _resolved_backend


def _resolve_backend() -> WhisperBackend:
    global _model, _resolved_backend
    # キャッシュ済みなら即返す
    if _model is not None:
        return _model

    with _model_initialization_lock:
        if _model is not None:
            return _model

        backend = _resolve_backend_name()

        if backend == "unavailable":
            if WHISPER_BACKEND != "mlx-whisper" and WhisperModel is None:
                raise BackendUnavailableError("faster-whisper is not installed")
            raise BackendUnavailableError("mlx-whisper is unavailable")

        if backend == "mlx-whisper":
            mlx_backend = _load_mlx_whisper()
            if mlx_backend is not None:
                _resolved_backend = "mlx-whisper"
                _model = mlx_backend
                return _model
            if WHISPER_BACKEND != "auto":
                _resolved_backend = "unavailable"
                raise BackendUnavailableError("mlx-whisper is unavailable")
            backend = "faster-whisper"
            _resolved_backend = backend

        if backend == "faster-whisper":
            if WhisperModel is None:
                _resolved_backend = "unavailable"
                raise BackendUnavailableError("faster-whisper is not installed")
            _resolved_backend = "faster-whisper"
            _model = WhisperModel(MODEL_SIZE, device="auto", compute_type="auto")
            return _model

        raise BackendUnavailableError(f"Unknown Whisper backend: {backend}")


@app.get("/health", response_model=None)
def health() -> dict[str, Optional[str]] | JSONResponse:
    resolved_backend = _resolve_backend_name()
    response: dict[str, Optional[str]] = {
        "status": "ok",
        "model": MODEL_SIZE,
        "backend": WHISPER_BACKEND,
        "resolved_backend": resolved_backend,
        "mlx_model": MLX_MODEL,
    }
    if resolved_backend == "unavailable":
        response["status"] = "degraded"
        if WHISPER_BACKEND != "mlx-whisper" and WhisperModel is None:
            response["error"] = "faster-whisper is not installed"
        else:
            response["error"] = "mlx-whisper is unavailable"
        return JSONResponse(response, status_code=503)
    if resolved_backend == "faster-whisper" and WhisperModel is None:
        _resolved_backend = "unavailable"
        response["status"] = "degraded"
        response["resolved_backend"] = "unavailable"
        response["error"] = "faster-whisper is not installed"
        return JSONResponse(response, status_code=503)
    return response


def _transcribe_mlx(model: WhisperBackend, path: str) -> str:
    result = model.transcribe(
        path,
        path_or_hf_repo=MLX_MODEL,
        language=LANGUAGE,
        temperature=0.0,
        no_speech_threshold=NO_SPEECH_THRESHOLD,
        condition_on_previous_text=False,
    )
    if isinstance(result, dict):
        return str(result.get("text", ""))
    return ""


def _transcribe_faster(model: WhisperBackend, path: str) -> str:
    segments, _ = model.transcribe(
        path,
        language=LANGUAGE,
        beam_size=BEAM_SIZE,
        vad_filter=VAD_FILTER,
        condition_on_previous_text=False,
        temperature=0.0,
        no_speech_threshold=NO_SPEECH_THRESHOLD,
    )
    return " ".join(s.text.strip() for s in segments if s.text.strip())


def _run_transcription(path: str) -> str:
    model = _resolve_backend()
    backend = _resolved_backend or get_backend()
    if backend == "mlx-whisper":
        return _transcribe_mlx(model, path)
    if backend == "faster-whisper":
        return _transcribe_faster(model, path)
    raise BackendUnavailableError(f"Unknown Whisper backend: {backend}")


@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)) -> dict[str, str]:
    filename = audio.filename or ""
    suffix = Path(filename).suffix.lower()
    content_type = (audio.content_type or "").split(";", 1)[0].strip().lower()
    allowed_types = ALLOWED_AUDIO_TYPES.get(suffix)
    if allowed_types is None or content_type not in allowed_types:
        raise HTTPException(status_code=415, detail="Unsupported audio format")

    raw = await audio.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Audio upload is too large")
    if not raw:
        raise HTTPException(status_code=400, detail="Audio upload is empty")

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(raw)
        tmp_path = tmp.name

    try:
        try:
            text = await asyncio.to_thread(_run_transcription, tmp_path)
        except BackendUnavailableError as error:
            raise HTTPException(status_code=503, detail="Whisper backend is unavailable") from error
        except RuntimeError as error:
            raise HTTPException(status_code=500, detail="Transcription failed") from error
    finally:
        Path(tmp_path).unlink(missing_ok=True)

    return {"text": text}
