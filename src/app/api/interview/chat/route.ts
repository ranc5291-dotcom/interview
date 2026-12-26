import { NextRequest, NextResponse } from 'next/server';
import { groqProvider } from '@/lib/ai/groq';
import { processConversation, type InterviewState } from '@/lib/interview/engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, state, screenContext, remainingSeconds } = body as {
      message: string;
      state: InterviewState;
      screenContext?: string;
      remainingSeconds?: number;
    };

    if (!message || !state) {
      return NextResponse.json({ error: 'Missing message or state' }, { status: 400 });
    }

    const enrichedMessage = screenContext
      ? `${message}\n\n[Interviewer note — latest shared-screen observation]\n${screenContext}`
      : message;

    const { aiResponse, updatedState, evaluation } = await processConversation(
      groqProvider,
      state,
      enrichedMessage,
      remainingSeconds
    );

    return NextResponse.json({
      response: aiResponse,
      state: updatedState,
      evaluation: evaluation ?? null,
      phase: updatedState.phase,
    });
  } catch (error) {
    console.error('[/api/interview/chat] Error:', error);
    return NextResponse.json({ error: 'Failed to process message' }, { status: 500 });
  }
}
