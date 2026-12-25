import { NextRequest, NextResponse } from 'next/server';
import { groqProvider } from '@/lib/ai/groq';
import {
  createInterviewState,
  generateGreeting,
  generateResumeQuestionPlan,
  type InterviewConfig,
} from '@/lib/interview/engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const config = body as InterviewConfig;

    if (!config.topic) {
      return NextResponse.json({ error: 'Missing interview topic' }, { status: 400 });
    }

    const fullConfig: InterviewConfig = {
      topic: config.topic,
      difficulty: config.difficulty || 'intermediate',
      durationMinutes: config.durationMinutes || 30,
      mode: config.mode || 'technical',
      programmingLanguage: config.programmingLanguage,
      resumeText: config.resumeText,
      structuredResume: config.structuredResume ?? null,
      jobDescription: config.jobDescription,
      focusAreas: config.focusAreas,
      focusSections: config.focusSections,
    };

    const state = createInterviewState(fullConfig);

    // When a resume is provided, generate a tailored question plan grounded strictly in the resume
    const hasResume = Boolean(
      fullConfig.structuredResume || (fullConfig.resumeText && fullConfig.resumeText.trim().length > 40)
    );
    if (
      hasResume &&
      (fullConfig.mode === 'resume' ||
        fullConfig.topic.toLowerCase().includes('resume') ||
        fullConfig.mode === 'full')
    ) {
      const resumePlan = await generateResumeQuestionPlan(groqProvider, fullConfig);
      if (resumePlan.length > 0) {
        state.questionPlan = resumePlan;
        state.currentQuestion = resumePlan[0].prompt;
      }
    }

    const { greeting, updatedState } = await generateGreeting(groqProvider, state);

    return NextResponse.json({ greeting, state: updatedState });
  } catch (error) {
    console.error('[/api/interview/start] Error:', error);
    return NextResponse.json({ error: 'Failed to start interview' }, { status: 500 });
  }
}
