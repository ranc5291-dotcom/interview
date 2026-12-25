import { NextRequest, NextResponse } from 'next/server';
import { groqTranscribeAudio } from '@/lib/ai/groq';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB

// Known Whisper hallucination phrases emitted on silence/background noise
const SILENCE_HALLUCINATIONS = new Set([
  'thank you',
  'thank you.',
  'thanks for watching',
  'thanks for watching.',
  'thank you for watching',
  'thank you for watching.',
  'you',
  'you.',
  'bye',
  'bye.',
  'subscribe',
  'subtitles by',
  'amara.org',
  '.',
  '...',
  '',
]);

function isLikelyHallucination(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/^[.,!?\s]+|[.,!?\s]+$/g, '');
  if (!normalized || normalized.length < 2) return true;
  if (SILENCE_HALLUCINATIONS.has(text.trim().toLowerCase()) || SILENCE_HALLUCINATIONS.has(normalized)) {
    return true;
  }
  if (/^(subtitles|transcribed by|music|applause|laughter|\s*\[.*\]\s*)$/i.test(normalized)) {
    return true;
  }
  return false;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audio = formData.get('audio');
    const topic = (formData.get('topic') as string | null)?.trim() || 'software engineering';
    const customPrompt = (formData.get('prompt') as string | null)?.trim();
    const durationMsRaw = formData.get('durationMs') as string | null;
    const durationMs = durationMsRaw ? Number(durationMsRaw) : 0;

    if (!audio || !(audio instanceof File)) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 });
    }

    if (audio.size < 1000) {
      return NextResponse.json({ text: '' });
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio recording is too large' }, { status: 400 });
    }

    const technicalPrompt =
      customPrompt ||
      `Technical mock interview about ${topic}. Common terms include API, REST, SQL, PostgreSQL, Redis, Big-O, time complexity, space complexity, load balancer, cache, LRU, microservices, database, schema, indexing, React, Node.js, Python, JavaScript, TypeScript, C++, DSA, hash map, binary search, dynamic programming, ACID, BASE, CAP theorem.`;

    const text = await groqTranscribeAudio({
      file: audio,
      language: 'en',
      prompt: technicalPrompt,
    });

    // Drop common Whisper silence hallucinations on very short clips
    if (durationMs > 0 && durationMs < 2000 && isLikelyHallucination(text)) {
      return NextResponse.json({ text: '' });
    }

    if (isLikelyHallucination(text)) {
      return NextResponse.json({ text: '' });
    }

    return NextResponse.json({ text });
  } catch (error) {
    console.error('[/api/interview/transcribe] Error:', error);
    const message = error instanceof Error ? error.message : 'Transcription failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
