"""Backend tests for the Veyrivo FastAPI service.

Run from the repository root:
    python -m unittest discover -s backend/tests -v
"""
from __future__ import annotations

import base64
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.tts import TTSUnavailableError  # noqa: E402

client = TestClient(app)


def valid_payload() -> dict:
    return {
        "config": {
            "topic": "Resume-Based",
            "mode": "resume",
            "durationMinutes": 30,
            "programmingLanguage": "python",
            "resumeText": (
                "Priya Sharma\nSenior Backend Engineer\n"
                "Skills: Python, FastAPI, PostgreSQL, AWS, Docker, Redis.\n"
                "Built order APIs at Acme Corp handling 2M requests/day."
            ),
            "jobDescription": (
                "Senior Backend Engineer at Acme Corp.\n"
                "Requirements: 5+ years Python, FastAPI, PostgreSQL, Redis, AWS, "
                "and experience designing scalable event-driven systems."
            ),
        },
        "state": {
            "phase": "technical",
            "currentQuestionIndex": 1,
            "questionPlan": [
                {"id": "q1", "stage": "introduction", "type": "conceptual"},
                {"id": "q2", "stage": "technical", "type": "conceptual"},
                {
                    "id": "q3",
                    "stage": "coding",
                    "type": "coding",
                    "starterCode": "def solve(items):\n    # TODO: implement\n    pass\n",
                },
                {
                    "id": "q4",
                    "stage": "system_design",
                    "type": "system_design",
                },
            ],
        },
        "response": "Nice explanation. Let's build on that with the next question.",
    }


def checks_by_id(body: dict) -> dict[str, dict]:
    return {item["id"]: item for item in body["checks"]}


class HealthAndVoiceTests(unittest.TestCase):
    def test_root_and_health(self) -> None:
        root = client.get("/")
        self.assertEqual(root.status_code, 200)
        self.assertEqual(root.json()["service"], "veyrivo-interview-backend")

        health = client.get("/health")
        self.assertEqual(health.status_code, 200)
        body = health.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["tts"]["engine"], "edge-tts")
        self.assertTrue(body["tts"]["available"])
        self.assertEqual(body["tts"]["default_voice"], "en-US-AvaNeural")

    def test_voices_endpoint(self) -> None:
        res = client.get("/voices")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["default"], "en-US-AvaNeural")
        ids = {voice["id"] for voice in body["voices"]}
        self.assertIn("en-US-AvaNeural", ids)
        self.assertIn("en-GB-SoniaNeural", ids)


class InterviewCheckTests(unittest.TestCase):
    def test_valid_resume_and_jd_session_passes(self) -> None:
        res = client.post("/api/interview/check", json=valid_payload())
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["status"], "pass")
        self.assertEqual(body["summary"]["failed"], 0)
        self.assertEqual(body["summary"]["warnings"], 0)
        self.assertIn("checked_at", body)
        by_id = checks_by_id(body)
        self.assertEqual(by_id["resume"]["status"], "pass")
        self.assertEqual(by_id["job_description"]["status"], "pass")
        self.assertEqual(by_id["plan_order"]["status"], "pass")
        self.assertEqual(by_id["coding_stubs"]["status"], "pass")

    def test_resume_mode_requires_resume_and_job_description(self) -> None:
        payload = {
            "config": {
                "topic": "Resume-Based",
                "mode": "resume",
                "durationMinutes": 30,
            },
        }
        res = client.post("/api/interview/check", json=payload)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertFalse(body["ok"])
        self.assertEqual(body["status"], "fail")
        by_id = checks_by_id(body)
        self.assertEqual(by_id["resume"]["status"], "fail")
        self.assertEqual(by_id["job_description"]["status"], "fail")
        self.assertEqual(by_id["language"]["status"], "warn")
        self.assertEqual(by_id["question_plan"]["status"], "warn")

    def test_detects_unordered_plan_and_missing_todo_stub(self) -> None:
        payload = valid_payload()
        payload["state"]["questionPlan"] = [
            {"id": "q1", "stage": "introduction", "type": "conceptual"},
            {
                "id": "q2",
                "stage": "coding",
                "type": "coding",
                "starterCode": "def solve():\n    return 42\n",
            },
            {"id": "q3", "stage": "technical", "type": "conceptual"},
            {"id": "q4", "stage": "system_design", "type": "system_design"},
        ]
        payload["state"]["currentQuestionIndex"] = 2
        payload["state"]["phase"] = "technical"

        res = client.post("/api/interview/check", json=payload)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertFalse(body["ok"])
        by_id = checks_by_id(body)
        self.assertEqual(by_id["plan_order"]["status"], "fail")
        self.assertEqual(by_id["coding_stubs"]["status"], "fail")
        self.assertIn("TODO", by_id["coding_stubs"]["detail"])

    def test_detects_missing_stage_and_mismatched_active_question(self) -> None:
        payload = valid_payload()
        payload["state"]["questionPlan"] = payload["state"]["questionPlan"][:3]
        payload["state"]["phase"] = "system_design"
        payload["state"]["currentQuestionIndex"] = 2

        res = client.post("/api/interview/check", json=payload)
        body = res.json()
        by_id = checks_by_id(body)
        self.assertEqual(by_id["plan_stages"]["status"], "fail")
        self.assertEqual(by_id["active_question"]["status"], "fail")

    def test_flags_leaked_prompt_or_json_response(self) -> None:
        payload = valid_payload()
        payload["response"] = '{"intent": "answer", "response": "hello"}'
        res = client.post("/api/interview/check", json=payload)
        body = res.json()
        by_id = checks_by_id(body)
        self.assertEqual(by_id["response"]["status"], "warn")
        self.assertTrue(body["ok"], "Response hygiene warnings should not fail the session")


class TextToSpeechTests(unittest.TestCase):
    def test_tts_returns_audio_and_forwards_voice_parameters(self) -> None:
        fake_audio = b"ID3" + b"\x00" * 64
        mock_synth = AsyncMock(return_value=fake_audio)
        with patch("app.main.synthesize_speech", new=mock_synth):
            res = client.post("/tts", json={"text": "Hello, I am ZenNat."})

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers["content-type"], "audio/mpeg")
        self.assertEqual(res.headers["x-tts-engine"], "edge-tts")
        self.assertEqual(res.headers["x-tts-voice"], "en-US-AvaNeural")
        self.assertEqual(res.content, fake_audio)
        mock_synth.assert_awaited_once_with(
            text="Hello, I am ZenNat.",
            voice="en-US-AvaNeural",
            rate="+4%",
            pitch="+0Hz",
            volume="+0%",
        )

    def test_tts_validates_text_voice_and_prosody(self) -> None:
        self.assertEqual(client.post("/tts", json={"text": ""}).status_code, 422)
        self.assertEqual(client.post("/tts", json={"text": "   "}).status_code, 422)
        self.assertEqual(
            client.post("/tts", json={"text": "hello", "voice": "xx-evil"}).status_code,
            422,
        )
        self.assertEqual(
            client.post("/tts", json={"text": "hello", "rate": "fast"}).status_code,
            422,
        )
        self.assertEqual(
            client.post("/tts", json={"text": "hello", "pitch": "10%"}).status_code,
            422,
        )

    def test_tts_reports_engine_unavailable_and_provider_errors(self) -> None:
        with patch(
            "app.main.synthesize_speech",
            new=AsyncMock(side_effect=TTSUnavailableError("edge-tts missing")),
        ):
            res = client.post("/tts", json={"text": "hello"})
        self.assertEqual(res.status_code, 503)
        self.assertIn("edge-tts missing", res.json()["detail"])

        with patch(
            "app.main.synthesize_speech",
            new=AsyncMock(side_effect=RuntimeError("provider down")),
        ):
            res = client.post("/tts", json={"text": "hello"})
        self.assertEqual(res.status_code, 502)
        self.assertIn("provider down", res.json()["detail"])

    def test_tts_timed_returns_audio_and_word_boundary_header(self) -> None:
        fake_audio = b"ID3" + b"\x00" * 64
        fake_words = [
            {"text": "Hello", "offsetMs": 100.0, "durationMs": 528.8},
            {"text": "ZenNat", "offsetMs": 640.0, "durationMs": 300.0},
        ]
        mock_synth = AsyncMock(return_value=(fake_audio, fake_words))
        with patch("app.main.synthesize_speech_timed", new=mock_synth):
            res = client.post("/tts/timed", json={"text": "Hello ZenNat."})

        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers["content-type"], "audio/mpeg")
        self.assertEqual(res.headers["x-tts-engine"], "edge-tts")
        self.assertEqual(res.headers["x-tts-voice"], "en-US-AvaNeural")
        self.assertEqual(res.content, fake_audio)
        decoded = json.loads(base64.b64decode(res.headers["x-tts-words"]).decode("utf-8"))
        self.assertEqual(decoded, fake_words)
        mock_synth.assert_awaited_once_with(
            text="Hello ZenNat.",
            voice="en-US-AvaNeural",
            rate="+4%",
            pitch="+0Hz",
            volume="+0%",
        )

    def test_tts_timed_validates_and_reports_errors(self) -> None:
        self.assertEqual(client.post("/tts/timed", json={"text": "  "}).status_code, 422)
        with patch(
            "app.main.synthesize_speech_timed",
            new=AsyncMock(side_effect=TTSUnavailableError("edge-tts missing")),
        ):
            res = client.post("/tts/timed", json={"text": "hello"})
        self.assertEqual(res.status_code, 503)
        self.assertIn("edge-tts missing", res.json()["detail"])


if __name__ == "__main__":
    unittest.main()
