import { NextRequest, NextResponse } from 'next/server';
import { getSafeUser } from '@/utils/supabase/server';
import { groqProvider } from '@/lib/ai/groq';
import { generateFinalReport, type InterviewState } from '@/lib/interview/engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { state } = body as { state: InterviewState };

    if (!state) {
      return NextResponse.json({ error: 'Invalid interview state' }, { status: 400 });
    }

    const userMessagesCount =
      state.conversation?.filter((m) => m.role === 'user').length ?? 0;
    const hasData =
      (state.questionsAsked?.length ?? 0) > 0 || userMessagesCount > 0;

    if (!hasData) {
      return NextResponse.json(
        { error: 'Please answer at least one question before generating a report.' },
        { status: 400 }
      );
    }

    const report = await generateFinalReport(groqProvider, state);

    // Save to Supabase (only for authenticated users)
    const { user, supabase } = await getSafeUser();

    if (user && supabase) {
      // 1. Create Interview Record
      const { data: interviewData, error: interviewError } = await supabase
        .from('interviews')
        .insert({
          user_id: user.id,
          topic: state.config.topic,
          difficulty: state.config.difficulty,
          mode: state.config.mode,
        })
        .select()
        .single();

      if (interviewError) {
        console.error('Error saving interview record:', interviewError);
      } else if (interviewData) {
        // 2. Create Report Record
        const { error: reportError } = await supabase
          .from('reports')
          .insert({
            interview_id: interviewData.id,
            user_id: user.id,
            overall_score: report.overallScore,
            summary: report.summary,
            strengths: report.strengths,
            weaknesses: report.weaknesses,
            learning_plan: report.learningPlan,
            full_transcript: state.questionsAsked,
          });

        if (reportError) {
          console.error('Error saving report record:', reportError);
        }
      }
    }

    return NextResponse.json({ report });
  } catch (error) {
    console.error('[/api/interview/report] Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate report' },
      { status: 500 }
    );
  }
}
