# Veyrivo Interview Backend (FastAPI)

FastAPI service that powers two things for the AI interview room:

1. **Natural neural voice** for the interviewer **ZenNat** using Microsoft Edge
   neural voices via [`edge-tts`](https://pypi.org/project/edge-tts/) (`POST /tts`).
2. **Independent validation** of resume/JD grounding, the strict 5-stage flow,
   question plan ordering, TODO-only coding stubs, and spoken response hygiene
   (`POST /api/interview/check`).

The Next.js app proxies to this service through:

- `POST /api/interview/tts` → `POST /tts`
- `GET /api/interview/check` → `GET /health`
- `POST /api/interview/check` → `POST /api/interview/check`

If the backend is offline, the interview room automatically falls back to the
browser voice so the session still works.

## Requirements

- Python 3.10+ (tested on 3.14)
- `fastapi`, `uvicorn`, `edge-tts`
- Internet access for the neural voice service at request time

## Install

From the repository root (`veyrivo/`):

```powershell
python -m pip install -r backend/requirements.txt
```

## Run

```powershell
python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Or from `package.json`:

```powershell
npm run backend
```

Useful URLs:

- http://127.0.0.1:8000/health
- http://127.0.0.1:8000/docs (Swagger UI)
- http://127.0.0.1:8000/voices

By default Next.js expects the backend at `http://127.0.0.1:8000`. Override it
with `INTERVIEW_BACKEND_URL` in `.env.local` if you host it elsewhere.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service + neural TTS availability |
| `GET` | `/voices` | Curated natural English voices (default `en-US-AvaNeural`) |
| `POST` | `/tts` | `{ text, voice?, rate?, pitch?, volume? }` → `audio/mpeg` |
| `POST` | `/api/interview/check` | Validate `{ config, state?, response? }` → pass/warn/fail checks |

## Tests

```powershell
python -m unittest discover -s backend/tests -v
```

or `npm run test:backend`.

## Interview avatar media credit

The ZenNat avatar video and still frames in `public/interviewer-zennat-*` use
the free Pexels stock clip [“Woman Talking In Front of the Camera” (5940726)](https://www.pexels.com/video/woman-talking-in-front-of-the-camera-5940726/)
under the [Pexels License](https://www.pexels.com/license/).
