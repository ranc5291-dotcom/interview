"""Veyrivo FastAPI backend.

Responsibilities:
- Neural (human-sounding) interviewer TTS via edge-tts: POST /tts
- Independent validation of interview sessions: POST /api/interview/check
- Health and voice discovery: GET /health, GET /voices

Run locally from the repository root:
    python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
"""
from __future__ import annotations

import asyncio
import base64
import json
import platform
import shutil
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import checks, tts
from .tts import (
    DEFAULT_PITCH,
    DEFAULT_RATE,
    DEFAULT_VOICE,
    DEFAULT_VOLUME,
    TTSUnavailableError,
    TTSValidationError,
    synthesize_speech,
    synthesize_speech_timed,
)

SERVICE_NAME = "veyrivo-interview-backend"
SERVICE_VERSION = "1.0.0"
TTS_TIMEOUT_SECONDS = 30

app = FastAPI(
    title="Veyrivo Interview Backend",
    version=SERVICE_VERSION,
    description=(
        "FastAPI service for natural neural interviewer voice (edge-tts) and "
        "independent interview session validation for the Veyrivo AI interview room."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class TTSRequest(BaseModel):
    text: str = Field(..., description="Text to speak (plain spoken text, no markdown)")
    voice: str = DEFAULT_VOICE
    rate: str = DEFAULT_RATE
    pitch: str = DEFAULT_PITCH
    volume: str = DEFAULT_VOLUME


class CheckRequest(BaseModel):
    config: dict[str, Any] | None = None
    state: dict[str, Any] | None = None
    response: str | None = None


class CheckSummary(BaseModel):
    passed: int
    warnings: int
    failed: int
    total: int


class CheckItem(BaseModel):
    id: str
    label: str
    status: str
    detail: str


class CheckResponse(BaseModel):
    ok: bool
    status: str
    summary: CheckSummary
    checks: list[CheckItem]
    checked_at: str


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@app.get("/")
def root() -> dict[str, Any]:
    return {
        "service": SERVICE_NAME,
        "version": SERVICE_VERSION,
        "docs": "/docs",
        "health": "/health",
        "endpoints": ["/health", "/voices", "/tts", "/api/interview/check"],
    }


@app.get("/health")
def health() -> dict[str, Any]:
    edge_available = tts.is_available()
    return {
        "status": "ok" if edge_available else "degraded",
        "service": SERVICE_NAME,
        "version": SERVICE_VERSION,
        "timestamp": _utc_now(),
        "python": platform.python_version(),
        "tts": {
            "engine": "edge-tts",
            "available": edge_available,
            "default_voice": DEFAULT_VOICE,
            "voices": len(tts.VOICES),
        },
        "checks": {
            "fastapi": True,
            "edge_tts": edge_available,
            "ffmpeg": bool(shutil.which("ffmpeg")),
        },
    }


@app.get("/voices")
def list_voices() -> dict[str, Any]:
    return {
        "default": DEFAULT_VOICE,
        "voices": tts.VOICES,
    }


@app.post(
    "/tts",
    response_class=Response,
    responses={
        200: {
            "content": {"audio/mpeg": {}},
            "description": "MP3 audio rendered by the neural interviewer voice.",
        },
        422: {"description": "Invalid text or voice parameters."},
        502: {"description": "Neural voice synthesis failed."},
        503: {"description": "Neural voice engine unavailable."},
        504: {"description": "Neural voice synthesis timed out."},
    },
)
async def text_to_speech(request: TTSRequest) -> Response:
    try:
        text, voice, rate, pitch, volume = tts.validate_request(
            request.text,
            request.voice,
            request.rate,
            request.pitch,
            request.volume,
        )
    except TTSValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        audio = await asyncio.wait_for(
            synthesize_speech(
                text=text,
                voice=voice,
                rate=rate,
                pitch=pitch,
                volume=volume,
            ),
            timeout=TTS_TIMEOUT_SECONDS,
        )
    except TTSUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=504,
            detail="Neural voice synthesis timed out. Please retry.",
        ) from exc
    except Exception as exc:  # pragma: no cover - network/provider failures
        raise HTTPException(
            status_code=502,
            detail=f"Neural voice synthesis failed: {exc}",
        ) from exc

    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Engine": "edge-tts",
            "X-TTS-Voice": voice,
        },
    )


@app.post(
    "/tts/timed",
    response_class=Response,
    responses={
        200: {
            "content": {"audio/mpeg": {}},
            "description": (
                "MP3 audio plus base64-encoded JSON word timings in X-TTS-Words."
            ),
        },
        422: {"description": "Invalid text or voice parameters."},
        502: {"description": "Neural voice synthesis failed."},
        503: {"description": "Neural voice engine unavailable."},
        504: {"description": "Neural voice synthesis timed out."},
    },
)
async def text_to_speech_timed(request: TTSRequest) -> Response:
    """Same audio contract as /tts, plus per-word timing marks for lip-sync."""
    try:
        text, voice, rate, pitch, volume = tts.validate_request(
            request.text,
            request.voice,
            request.rate,
            request.pitch,
            request.volume,
        )
    except TTSValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        audio, words = await asyncio.wait_for(
            synthesize_speech_timed(
                text=text,
                voice=voice,
                rate=rate,
                pitch=pitch,
                volume=volume,
            ),
            timeout=TTS_TIMEOUT_SECONDS,
        )
    except TTSUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=504,
            detail="Neural voice synthesis timed out. Please retry.",
        ) from exc
    except Exception as exc:  # pragma: no cover - network/provider failures
        raise HTTPException(
            status_code=502,
            detail=f"Neural voice synthesis failed: {exc}",
        ) from exc

    encoded_words = base64.b64encode(
        json.dumps(words, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ).decode("ascii")
    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Engine": "edge-tts",
            "X-TTS-Voice": voice,
            "X-TTS-Words": encoded_words,
        },
    )


@app.post("/api/interview/check", response_model=CheckResponse)
def check_interview(payload: CheckRequest) -> CheckResponse:
    result = checks.validate_interview_payload(payload.model_dump())
    result["checked_at"] = _utc_now()
    return CheckResponse(**result)
