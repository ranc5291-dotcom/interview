import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 15;

const BACKEND_URL = (process.env.INTERVIEW_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const CHECK_TIMEOUT_MS = 8_000;

/** Proxy the FastAPI backend health check. */
export async function GET() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    console.warn('[/api/interview/check] Backend health unavailable:', error);
    return NextResponse.json(
      { status: 'offline', error: 'Interview validation backend unavailable.', fallback: true },
      { status: 503 }
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Validate an interview config/state using the FastAPI backend. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);

    try {
      const res = await fetch(`${BACKEND_URL}/api/interview/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      return NextResponse.json(data, { status: res.status });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    console.warn('[/api/interview/check] Backend validation unavailable:', error);
    return NextResponse.json(
      {
        ok: false,
        status: 'unavailable',
        error: 'Interview validation backend unavailable.',
        checks: [],
        fallback: true,
      },
      { status: 503 }
    );
  }
}
