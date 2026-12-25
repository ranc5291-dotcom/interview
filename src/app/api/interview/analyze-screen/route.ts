import { NextRequest, NextResponse } from 'next/server';
import { groqAnalyzeImage } from '@/lib/ai/groq';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, mimeType, topic, currentQuestion } = body as {
      imageBase64?: string;
      mimeType?: string;
      topic?: string;
      currentQuestion?: string;
    };

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return NextResponse.json({ error: 'Missing screen capture' }, { status: 400 });
    }

    if (imageBase64.length > 4_000_000) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const prompt = `You are a senior technical interviewer observing the candidate's shared screen during a ${topic || 'technical'} interview.
Current interview question context: ${currentQuestion || 'General coding / system design discussion'}

Describe what you see on the screen (IDE, code, diagrams, terminal output, browser tabs) in 3-5 bullet points.
Then give 2-3 concise coaching hints — do NOT give the full solution.
If you cannot read text clearly, say what is visible and ask the candidate to zoom in or scroll.`;

    const analysis = await groqAnalyzeImage({
      imageBase64,
      mimeType,
      prompt,
    });

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error('[/api/interview/analyze-screen]', error);
    return NextResponse.json(
      { error: 'Screen analysis unavailable. Continue by explaining your approach out loud.' },
      { status: 500 }
    );
  }
}
