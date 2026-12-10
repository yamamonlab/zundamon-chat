"""Contract tests for the Whisper upload boundary and backend resolution."""

from __future__ import annotations

import asyncio
import sys
import threading
import time
import types
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import main as whisper_main


class FakeFasterWhisper:
    def __init__(self, text: str = "faster-whisper text") -> None:
        self.text = text
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def transcribe(self, audio: str, **kwargs: Any) -> tuple[list[SimpleNamespace], None]:
        self.calls.append((audio, kwargs))
        return [SimpleNamespace(text=self.text)], None


@pytest.fixture
def faster_backend(monkeypatch: pytest.MonkeyPatch) -> FakeFasterWhisper:
    model = FakeFasterWhisper()
    monkeypatch.setattr(whisper_main, "get_backend", lambda: "faster-whisper")
    monkeypatch.setattr(whisper_main, "_resolve_backend", lambda: model)
    return model


@pytest.fixture
def recorded_temp_paths(monkeypatch: pytest.MonkeyPatch) -> list[Path]:
    paths: list[Path] = []
    real_named_temporary_file = whisper_main.tempfile.NamedTemporaryFile

    def recording_named_temporary_file(*args: Any, **kwargs: Any) -> Any:
        handle = real_named_temporary_file(*args, **kwargs)
        paths.append(Path(handle.name))
        return handle

    monkeypatch.setattr(
        whisper_main.tempfile,
        "NamedTemporaryFile",
        recording_named_temporary_file,
    )
    return paths


def test_transcribe_rejects_empty_upload() -> None:
    client = TestClient(whisper_main.app)

    response = client.post(
        "/transcribe",
        files={"audio": ("empty.webm", b"", "audio/webm")},
    )

    assert response.status_code == 400


def test_transcribe_rejects_oversized_upload(faster_backend: FakeFasterWhisper) -> None:
    client = TestClient(whisper_main.app)
    payload = b"x" * (5 * 1024 * 1024 + 1)

    response = client.post(
        "/transcribe",
        files={"audio": ("oversized.webm", payload, "audio/webm")},
    )

    assert response.status_code == 413
    assert faster_backend.calls == []


def test_content_length_rejection_preserves_cors_and_skips_parser(
    faster_backend: FakeFasterWhisper,
    recorded_temp_paths: list[Path],
) -> None:
    async def request() -> httpx.Response:
        transport = httpx.ASGITransport(app=whisper_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            return await client.post(
                "/transcribe",
                headers={
                    "Origin": "http://tauri.localhost",
                    "Content-Type": "multipart/form-data; boundary=test-boundary",
                    "Content-Length": str(whisper_main.MAX_REQUEST_BYTES + 1),
                },
                content=b"not-read",
            )

    response = asyncio.run(request())

    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://tauri.localhost"
    assert faster_backend.calls == []
    assert recorded_temp_paths == []


def test_chunked_multipart_rejection_preserves_cors_and_skips_parser(
    faster_backend: FakeFasterWhisper,
    recorded_temp_paths: list[Path],
) -> None:
    boundary = b"test-boundary"
    preamble = (
        b"--"
        + boundary
        + b"\r\n"
        b'Content-Disposition: form-data; name="audio"; filename="oversized.webm"\r\n'
        b"Content-Type: audio/webm\r\n\r\n"
    )
    closing = b"\r\n--" + boundary + b"--\r\n"

    async def oversized_chunks():
        yield preamble
        remaining = whisper_main.MAX_REQUEST_BYTES + 1 - len(preamble) - len(closing)
        while remaining > 0:
            chunk_size = min(64 * 1024, remaining)
            yield b"x" * chunk_size
            remaining -= chunk_size
        yield closing

    async def request() -> httpx.Response:
        transport = httpx.ASGITransport(app=whisper_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            return await client.post(
                "/transcribe",
                headers={
                    "Origin": "http://tauri.localhost",
                    "Content-Type": "multipart/form-data; boundary=test-boundary",
                },
                content=oversized_chunks(),
            )

    response = asyncio.run(request())

    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://tauri.localhost"
    assert faster_backend.calls == []
    assert recorded_temp_paths == []


def test_transcribe_rejects_untrusted_origin(faster_backend: FakeFasterWhisper) -> None:
    client = TestClient(whisper_main.app)

    response = client.post(
        "/transcribe",
        headers={"Origin": "https://untrusted.example"},
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 403
    assert faster_backend.calls == []


def test_transcribe_allows_missing_origin(faster_backend: FakeFasterWhisper) -> None:
    response = TestClient(whisper_main.app).post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 200


def test_transcribe_allows_defined_tauri_origin(faster_backend: FakeFasterWhisper) -> None:
    response = TestClient(whisper_main.app).post(
        "/transcribe",
        headers={"Origin": "http://tauri.localhost"},
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 200


@pytest.mark.parametrize(
    ("filename", "content_type"),
    [
        ("recording.webm", "application/octet-stream"),
        ("recording.txt", "audio/webm"),
    ],
)
def test_transcribe_rejects_disallowed_mime_or_extension(
    faster_backend: FakeFasterWhisper,
    filename: str,
    content_type: str,
) -> None:
    client = TestClient(whisper_main.app)

    response = client.post(
        "/transcribe",
        files={"audio": (filename, b"audio bytes", content_type)},
    )

    assert response.status_code == 415
    assert faster_backend.calls == []


def test_transcribe_deletes_temp_file_after_success(
    faster_backend: FakeFasterWhisper,
    recorded_temp_paths: list[Path],
) -> None:
    client = TestClient(whisper_main.app)

    response = client.post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 200
    assert response.json() == {"text": "faster-whisper text"}
    assert len(recorded_temp_paths) == 1
    assert not recorded_temp_paths[0].exists()


def test_transcribe_deletes_temp_file_when_backend_errors(
    monkeypatch: pytest.MonkeyPatch,
    recorded_temp_paths: list[Path],
) -> None:
    def raise_backend_error() -> FakeFasterWhisper:
        raise RuntimeError("backend failed")

    monkeypatch.setattr(whisper_main, "get_backend", lambda: "faster-whisper")
    monkeypatch.setattr(whisper_main, "_resolve_backend", raise_backend_error)
    client = TestClient(whisper_main.app, raise_server_exceptions=False)

    response = client.post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Transcription failed"}
    assert len(recorded_temp_paths) == 1
    assert not recorded_temp_paths[0].exists()


def test_auto_backend_fallback_dispatches_with_resolved_faster_backend(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    faster_model = FakeFasterWhisper(text="resolved faster-whisper text")

    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "auto")
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "_mlx_whisper", None)
    monkeypatch.setattr(whisper_main, "_mlx_import_error", None)
    monkeypatch.setattr(whisper_main, "_should_prefer_mlx", lambda: True)
    monkeypatch.setattr(whisper_main, "_load_mlx_whisper", lambda: None)
    monkeypatch.setattr(whisper_main, "WhisperModel", lambda *args, **kwargs: faster_model)
    client = TestClient(whisper_main.app)

    response = client.post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 200
    assert response.json() == {"text": "resolved faster-whisper text"}
    assert whisper_main._resolved_backend == "faster-whisper"
    assert len(faster_model.calls) == 1


def test_environment_and_platform_backend_helpers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TEST_BOOL", "yes")
    monkeypatch.setenv("TEST_INT", "not-an-int")
    assert whisper_main._parse_bool_env("TEST_BOOL", "false") is True
    assert whisper_main._parse_int_env("TEST_INT", 7) == 7

    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "faster-whisper")
    assert whisper_main.get_backend() == "faster-whisper"
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "auto")
    monkeypatch.setattr(whisper_main.platform, "system", lambda: "Linux")
    assert whisper_main._should_prefer_mlx() is False
    monkeypatch.setattr(whisper_main.platform, "system", lambda: "Darwin")
    monkeypatch.setattr(whisper_main.platform, "machine", lambda: "x86_64")
    assert whisper_main._should_prefer_mlx() is False
    monkeypatch.setattr(whisper_main.platform, "machine", lambda: "arm64")
    assert whisper_main._should_prefer_mlx() is True
    assert whisper_main.get_backend() == "mlx-whisper"


def test_mlx_loader_caches_imported_backend(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_mlx = types.SimpleNamespace(transcribe=lambda *args, **kwargs: {"text": "ok"})
    monkeypatch.setitem(sys.modules, "mlx_whisper", fake_mlx)
    monkeypatch.setattr(whisper_main, "_mlx_whisper", None)
    monkeypatch.setattr(whisper_main, "_mlx_import_error", None)

    assert whisper_main._load_mlx_whisper() is fake_mlx
    assert whisper_main._load_mlx_whisper() is fake_mlx


def test_resolve_backend_reuses_cached_model(monkeypatch: pytest.MonkeyPatch) -> None:
    cached = FakeFasterWhisper()
    monkeypatch.setattr(whisper_main, "_model", cached)
    monkeypatch.setattr(whisper_main, "get_backend", lambda: "faster-whisper")

    assert whisper_main._resolve_backend() is cached


def test_explicit_mlx_backend_reports_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "mlx-whisper")
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_mlx_import_error", "Metal unavailable")
    monkeypatch.setattr(whisper_main, "_load_mlx_whisper", lambda: None)

    with pytest.raises(RuntimeError, match="mlx-whisper is unavailable"):
        whisper_main._resolve_backend()


def test_health_marks_explicit_mlx_import_failure_as_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "mlx-whisper")
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "_mlx_whisper", None)
    monkeypatch.setattr(whisper_main, "_mlx_import_error", "Metal unavailable")
    monkeypatch.setattr(whisper_main, "_load_mlx_whisper", lambda: None)

    response = TestClient(whisper_main.app).get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["resolved_backend"] == "unavailable"
    assert response.json()["error"] == "mlx-whisper is unavailable"


def test_mlx_transcription_returns_text_or_empty() -> None:
    class FakeMlx:
        def transcribe(self, audio: str, **kwargs: Any) -> dict[str, str]:
            return {"text": "mlx result"}

    assert whisper_main._transcribe_mlx(FakeMlx(), "/tmp/audio.webm") == "mlx result"

    class EmptyMlx:
        def transcribe(self, audio: str, **kwargs: Any) -> list[str]:
            return []

    assert whisper_main._transcribe_mlx(EmptyMlx(), "/tmp/audio.webm") == ""


def test_health_reports_backend_metadata(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "auto")
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "WhisperModel", FakeFasterWhisper)
    monkeypatch.setattr(whisper_main, "get_backend", lambda: "faster-whisper")

    response = TestClient(whisper_main.app).get("/health")

    assert response.status_code == 200
    assert response.json()["resolved_backend"] == "faster-whisper"


def test_health_resolves_mlx_import_failure_before_first_transcription(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "auto")
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_should_prefer_mlx", lambda: True)
    monkeypatch.setattr(whisper_main, "_load_mlx_whisper", lambda: None)
    monkeypatch.setattr(whisper_main, "WhisperModel", FakeFasterWhisper)

    response = TestClient(whisper_main.app).get("/health")

    assert response.status_code == 200
    assert response.json()["resolved_backend"] == "faster-whisper"


def test_health_marks_explicit_faster_backend_missing_as_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "faster-whisper")
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "WhisperModel", None)

    response = TestClient(whisper_main.app).get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["resolved_backend"] == "unavailable"
    assert "faster-whisper is not installed" in response.json()["error"]


def test_health_marks_auto_backend_unavailable_when_mlx_and_faster_are_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "auto")
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_mlx_import_error", None)
    monkeypatch.setattr(whisper_main, "_should_prefer_mlx", lambda: True)
    monkeypatch.setattr(whisper_main, "_load_mlx_whisper", lambda: None)
    monkeypatch.setattr(whisper_main, "WhisperModel", None)

    response = TestClient(whisper_main.app).get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"
    assert response.json()["resolved_backend"] == "unavailable"
    assert "faster-whisper is not installed" in response.json()["error"]


def test_transcribe_reports_missing_faster_backend_clearly(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "faster-whisper")
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "WhisperModel", None)

    response = TestClient(whisper_main.app, raise_server_exceptions=False).post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 503
    assert response.json() == {"detail": "Whisper backend is unavailable"}


def test_transcribe_does_not_expose_runtime_error_details(monkeypatch: pytest.MonkeyPatch) -> None:
    secret_detail = "decoder-internal-token-7f3c9d"

    def fail_with_internal_detail(path: str) -> str:
        raise RuntimeError(f"decoder failed: {secret_detail}")

    monkeypatch.setattr(whisper_main, "_run_transcription", fail_with_internal_detail)

    response = TestClient(whisper_main.app, raise_server_exceptions=False).post(
        "/transcribe",
        files={"audio": ("recording.webm", b"audio bytes", "audio/webm")},
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Transcription failed"}
    assert secret_detail not in response.text


def test_max_inference_concurrency_is_clamped(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("WHISPER_MAX_CONCURRENCY", "99")
    assert whisper_main._resolve_max_inference_concurrency() == 4

    monkeypatch.setenv("WHISPER_MAX_CONCURRENCY", "0")
    assert whisper_main._resolve_max_inference_concurrency() == 1


def test_content_length_is_rejected_before_asgi_receive() -> None:
    calls = 0
    sent: list[dict[str, object]] = []

    async def receive() -> dict[str, object]:
        nonlocal calls
        calls += 1
        raise AssertionError("oversized content-length must be rejected before receive")

    async def send(message: dict[str, object]) -> None:
        sent.append(message)

    async def downstream(scope: dict[str, object], receive: Any, send: Any) -> None:
        await receive()

    scope = {
        "type": "http",
        "method": "POST",
        "path": "/transcribe",
        "headers": [(b"content-length", str(whisper_main.MAX_REQUEST_BYTES + 1).encode())],
    }

    asyncio.run(whisper_main.UploadSizeLimitMiddleware(downstream)(scope, receive, send))

    assert calls == 0
    assert sent[0]["status"] == 413


def test_chunked_upload_is_rejected_during_asgi_receive() -> None:
    chunks: list[dict[str, object]] = [
        {"type": "http.request", "body": b"x" * (1024 * 1024), "more_body": True}
        for _ in range(6)
    ]
    chunks.append({"type": "http.request", "body": b"sentinel", "more_body": False})
    received = 0
    sent: list[dict[str, object]] = []

    async def receive() -> dict[str, object]:
        nonlocal received
        received += 1
        return chunks.pop(0)

    async def send(message: dict[str, object]) -> None:
        sent.append(message)

    async def downstream(scope: dict[str, object], receive: Any, send: Any) -> None:
        while True:
            message = await receive()
            if not message.get("more_body", False):
                return

    scope = {"type": "http", "method": "POST", "path": "/transcribe", "headers": []}

    asyncio.run(whisper_main.UploadSizeLimitMiddleware(downstream)(scope, receive, send))

    assert sent[0]["status"] == 413
    assert received < 7
    assert chunks == [{"type": "http.request", "body": b"sentinel", "more_body": False}]


def test_transcription_admission_is_bounded_before_parser(
    monkeypatch: pytest.MonkeyPatch,
    recorded_temp_paths: list[Path],
) -> None:
    monkeypatch.setattr(whisper_main, "_request_slots", threading.BoundedSemaphore(2))
    active = 0
    maximum = 0
    state_lock = threading.Lock()
    entered = threading.Event()
    release = threading.Event()

    def fake_run(path: str) -> str:
        nonlocal active, maximum
        with state_lock:
            active += 1
            maximum = max(maximum, active)
            if active == 2:
                entered.set()
        assert release.wait(timeout=1)
        with state_lock:
            active -= 1
        return Path(path).name

    monkeypatch.setattr(whisper_main, "_run_transcription", fake_run)

    async def run() -> list[str]:
        transport = httpx.ASGITransport(app=whisper_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            tasks = [
                asyncio.create_task(
                    client.post(
                        "/transcribe",
                        files={"audio": (f"hold-{index}.webm", b"audio bytes", "audio/webm")},
                    ),
                )
                for index in range(12)
            ]
            assert await asyncio.to_thread(entered.wait, 1)
            release.set()
            responses = await asyncio.gather(*tasks)
            return [str(response.status_code) for response in responses]

    statuses = asyncio.run(run())

    assert statuses.count("200") == 2
    assert statuses.count("429") == 10
    assert maximum == 2
    assert all(not path.exists() for path in recorded_temp_paths)


def test_backend_model_initialization_is_single_flight(monkeypatch: pytest.MonkeyPatch) -> None:
    model = FakeFasterWhisper()
    initializations = 0
    initialization_lock = threading.Lock()

    def build_model(*args: Any, **kwargs: Any) -> FakeFasterWhisper:
        nonlocal initializations
        with initialization_lock:
            initializations += 1
        time.sleep(0.02)
        return model

    monkeypatch.setattr(whisper_main, "WHISPER_BACKEND", "faster-whisper")
    monkeypatch.setattr(whisper_main, "_model", None)
    monkeypatch.setattr(whisper_main, "_resolved_backend", None)
    monkeypatch.setattr(whisper_main, "WhisperModel", build_model)

    async def resolve_in_parallel() -> list[whisper_main.WhisperBackend]:
        return await asyncio.gather(
            asyncio.to_thread(whisper_main._resolve_backend),
            asyncio.to_thread(whisper_main._resolve_backend),
        )

    models = asyncio.run(resolve_in_parallel())

    assert initializations == 1
    assert models == [model, model]
