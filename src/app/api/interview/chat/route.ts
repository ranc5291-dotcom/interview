import { NextRequest, NextResponse } from 'next/server';
import { groqProvider } from '@/lib/ai/groq';
import {
  processConversation,
  type CodeContextInput,
  type InterviewState,
} from '@/lib/interview/engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, state, screenContext, remainingSeconds, codeContext } = body as {
      message: string;
      state: InterviewState;
      screenContext?: string;
      remainingSeconds?: number;
      codeContext?: CodeContextInput;
    };

    if (!message || !state) {
      return NextResponse.json({ error: 'Missing message or state' }, { status: 400 });
    }

    const enrichedMessage = screenContext
      ? `${message}\n\n[Interviewer note — latest shared-screen observation]\n${screenContext}`
      : message;

    const safeCodeContext: CodeContextInput | undefined =
      codeContext && typeof codeContext === 'object' && typeof codeContext.code === 'string'
        ? {
            questionId: typeof codeContext.questionId === 'string' ? codeContext.questionId : undefined,
            language: typeof codeContext.language === 'string' ? codeContext.language : undefined,
            code: codeContext.code,
            output: typeof codeContext.output === 'string' ? codeContext.output : undefined,
            status: typeof codeContext.status === 'string' ? codeContext.status : undefined,
            submitted: Boolean(codeContext.submitted),
          }
        : undefined;

    const { aiResponse, updatedState, evaluation } = await processConversation(
      groqProvider,
      state,
      enrichedMessage,
      remainingSeconds,
      safeCodeContext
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
