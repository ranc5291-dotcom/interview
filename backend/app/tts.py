"""Neural text-to-speech powered by Microsoft Edge online voices (edge-tts).

The interviewer voice is rendered server-side as MP3 so the browser gets a
natural, human-sounding voice with consistent pacing instead of relying on the
robotic local system voices exposed by the Web Speech API.
"""
from __future__ import annotations

import re
from typing import Any

try:  # pragma: no cover - import guard is exercised via availability()
    import edge_tts
except ImportError:  # pragma: no cover
    edge_tts = None  # type: ignore[assignment]


DEFAULT_VOICE = "en-US-AvaNeural"
DEFAULT_RATE = "+4%"
DEFAULT_PITCH = "+0Hz"
DEFAULT_VOLUME = "+0%"
MAX_TEXT_LENGTH = 3000

# Curated natural English voices. Keeping an allow-list means user input can
# never be used to request arbitrary remote resources from edge-tts.
VOICES: list[dict[str, str]] = [
    {
        "id": "en-US-AvaNeural",
        "name": "Ava",
        "locale": "en-US",
        "gender": "Female",
        "style": "Warm, natural conversational interviewer (default)",
    },
    {
        "id": "en-US-AriaNeural",
        "name": "Aria",
        "locale": "en-US",
        "gender": "Female",
        "style": "Confident, expressive news-style delivery",
    },
    {
        "id": "en-US-EmmaNeural",
        "name": "Emma",
        "locale": "en-US",
        "gender": "Female",
        "style": "Friendly, upbeat and clear",
    },
    {
        "id": "en-US-JennyNeural",
        "name": "Jenny",
        "locale": "en-US",
        "gender": "Female",
        "style": "Calm, familiar assistant voice",
    },
    {
        "id": "en-GB-SoniaNeural",
        "name": "Sonia",
        "locale": "en-GB",
        "gender": "Female",
        "style": "Polished British English",
    },
    {
        "id": "en-GB-LibbyNeural",
        "name": "Libby",
        "locale": "en-GB",
        "gender": "Female",
        "style": "Bright British English",
    },
    {
        "id": "en-IN-NeerjaNeural",
        "name": "Neerja",
        "locale": "en-IN",
        "gender": "Female",
        "style": "Warm Indian English",
    },
    {
        "id": "en-AU-NatashaNeural",
        "name": "Natasha",
        "locale": "en-AU",
        "gender": "Female",
        "style": "Friendly Australian English",
    },
]

VOICE_IDS = {voice["id"] for voice in VOICES}

_RATE_RE = re.compile(r"^[+-]\d{1,3}%$")
_PITCH_RE = re.compile(r"^[+-]\d{1,3}Hz$")
_VOLUME_RE = re.compile(r"^[+-]\d{1,3}%$")


class TTSValidationError(ValueError):
    """Raised when a TTS request is outside the supported input bounds."""


class TTSUnavailableError(RuntimeError):
    """Raised when the neural voice engine is not installed."""


def is_available() -> bool:
    return edge_tts is not None


def validate_request(
    text: str,
    voice: str,
    rate: str,
    pitch: str,
    volume: str,
) -> tuple[str, str, str, str, str]:
    clean_text = " ".join((text or "").split())
    if not clean_text:
        raise TTSValidationError("Text must not be empty.")
    if len(clean_text) > MAX_TEXT_LENGTH:
        raise TTSValidationError(
            f"Text is too long ({len(clean_text)} chars). Maximum is {MAX_TEXT_LENGTH}."
        )
    if voice not in VOICE_IDS:
        raise TTSValidationError(f"Unsupported voice: {voice}")
    if not _RATE_RE.match(rate):
        raise TTSValidationError("Rate must look like '+4%' or '-10%'.")
    if not _PITCH_RE.match(pitch):
        raise TTSValidationError("Pitch must look like '+0Hz' or '-5Hz'.")
    if not _VOLUME_RE.match(volume):
        raise TTSValidationError("Volume must look like '+0%'.")
    return clean_text, voice, rate, pitch, volume


async def synthesize_speech(
    text: str,
    voice: str = DEFAULT_VOICE,
    rate: str = DEFAULT_RATE,
    pitch: str = DEFAULT_PITCH,
    volume: str = DEFAULT_VOLUME,
) -> bytes:
    """Render ``text`` to MP3 bytes using the selected neural voice."""
    if edge_tts is None:
        raise TTSUnavailableError(
            "edge-tts is not installed. Run: python -m pip install -r backend/requirements.txt"
        )

    communicate = edge_tts.Communicate(
        text,
        voice,
        rate=rate,
        pitch=pitch,
        volume=volume,
    )
    audio_parts: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            audio_parts.append(chunk["data"])

    audio = b"".join(audio_parts)
    if not audio:
        raise RuntimeError("The neural voice service returned no audio.")
    return audio


def _word_timing(chunk: dict[str, Any]) -> dict[str, Any] | None:
    """Convert one edge-tts WordBoundary event to browser-friendly milliseconds.

    edge-tts reports ``offset`` and ``duration`` in 100-nanosecond ticks.
    """
    text = str(chunk.get("text") or "").strip()
    offset = chunk.get("offset")
    duration = chunk.get("duration")
    if not text or not isinstance(offset, (int, float)) or not isinstance(duration, (int, float)):
        return None
    return {
        "text": text,
        "offsetMs": round(max(0.0, offset) / 10_000.0, 1),
        "durationMs": round(max(1_000.0, duration) / 10_000.0, 1),
    }


async def synthesize_speech_timed(
    text: str,
    voice: str = DEFAULT_VOICE,
    rate: str = DEFAULT_RATE,
    pitch: str = DEFAULT_PITCH,
    volume: str = DEFAULT_VOLUME,
) -> tuple[bytes, list[dict[str, Any]]]:
    """Render MP3 audio plus per-word timing marks for lip-synced playback.

    Returns ``(audio_bytes, words)`` where each word looks like
    ``{"text": "Hello", "offsetMs": 100.0, "durationMs": 528.8}``.
    """
    if edge_tts is None:
        raise TTSUnavailableError(
            "edge-tts is not installed. Run: python -m pip install -r backend/requirements.txt"
        )

    communicate = edge_tts.Communicate(
        text,
        voice,
        rate=rate,
        pitch=pitch,
        volume=volume,
        boundary="WordBoundary",
    )
    audio_parts: list[bytes] = []
    words: list[dict[str, Any]] = []
    async for chunk in communicate.stream():
        chunk_type = chunk.get("type")
        if chunk_type == "audio" and chunk.get("data"):
            audio_parts.append(chunk["data"])
        elif chunk_type == "WordBoundary":
            timing = _word_timing(chunk)
            if timing is not None:
                words.append(timing)

    audio = b"".join(audio_parts)
    if not audio:
        raise RuntimeError("The neural voice service returned no audio.")
    words.sort(key=lambda item: item["offsetMs"])
    return audio, words
