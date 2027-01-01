import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 30;

const BACKEND_URL = (process.env.INTERVIEW_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const TTS_TIMEOUT_MS = 25_000;

/**
 * Proxy neural interviewer speech to the Python FastAPI backend.
 *
 * Prefers `/tts/timed`, which returns the MP3 plus a base64 JSON header of
 * per-word timings (`X-TTS-Words`) used by the avatar for accurate lip-sync.
 * Falls back to the legacy `/tts` endpoint for older backends. Returns 503
 * with { fallback: true } when the backend is offline so the client can
 * seamlessly fall back to the browser speech synthesizer.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const text = typeof body?.text === 'string' ? body.text.trim() : '';

    if (!text) {
      return NextResponse.json({ error: 'Missing text to speak.' }, { status: 400 });
    }
    if (text.length > 2000) {
      return NextResponse.json({ error: 'Text is too long for a single speech chunk.' }, { status: 413 });
    }

    const payload: Record<string, string> = { text };
    if (typeof body?.voice === 'string' && body.voice.trim()) payload.voice = body.voice.trim();
    if (typeof body?.rate === 'string' && body.rate.trim()) payload.rate = body.rate.trim();
    if (typeof body?.pitch === 'string' && body.pitch.trim()) payload.pitch = body.pitch.trim();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

    const postBackend = (path: '/tts/timed' | '/tts') =>
      fetch(`${BACKEND_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        cache: 'no-store',
      });

    let backendResponse: Response;
    try {
      backendResponse = await postBackend('/tts/timed');
      // Older backend without the timed route: keep working with plain audio.
      if (backendResponse.status === 404 || backendResponse.status === 405) {
        backendResponse = await postBackend('/tts');
      }
    } catch (error) {
      console.warn('[/api/interview/tts] Neural voice backend unavailable:', error);
      return NextResponse.json(
        { error: 'Neural voice backend unavailable.', fallback: true },
        { status: 503 }
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!backendResponse.ok) {
      const detail = await backendResponse.text().catch(() => '');
      console.warn(`[/api/interview/tts] Backend returned ${backendResponse.status}: ${detail.slice(0, 200)}`);
      return NextResponse.json(
        { error: 'Neural voice synthesis failed.', fallback: true },
        { status: 503 }
      );
    }

    const contentType = backendResponse.headers.get('content-type') || 'audio/mpeg';
    if (!contentType.includes('audio')) {
      return NextResponse.json(
        { error: 'Backend returned a non-audio response.', fallback: true },
        { status: 503 }
      );
    }

    const audio = await backendResponse.arrayBuffer();
    if (audio.byteLength === 0) {
      return NextResponse.json(
        { error: 'Backend returned empty audio.', fallback: true },
        { status: 503 }
      );
    }

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Length': String(audio.byteLength),
      'Cache-Control': 'no-store',
      'X-Voice-Engine': backendResponse.headers.get('x-tts-engine') || 'edge-tts',
      'X-Voice-Id': backendResponse.headers.get('x-tts-voice') || 'en-US-AvaNeural',
    };
    const wordTimings = backendResponse.headers.get('x-tts-words');
    if (wordTimings) {
      headers['X-TTS-Words'] = wordTimings;
    }

    return new NextResponse(Buffer.from(audio), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error('[/api/interview/tts] Error:', error);
    return NextResponse.json(
      { error: 'Could not synthesize neural voice audio.', fallback: true },
      { status: 500 }
    );
  }
}
