import { NextRequest, NextResponse } from 'next/server';
import { groqProvider } from '@/lib/ai/groq';
import {
  createInterviewState,
  generateGreeting,
  generateResumeQuestionPlan,
  type InterviewConfig,
} from '@/lib/interview/engine';
import { detectPrimaryLanguageFromResume } from '@/lib/interview/resume-parser';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const config = body as InterviewConfig;

    if (!config.topic) {
      return NextResponse.json({ error: 'Missing interview topic' }, { status: 400 });
    }

    const hasResume = Boolean(
      config.structuredResume || (config.resumeText && config.resumeText.trim().length > 40)
    );
    const isResumeMode =
      config.mode === 'resume' || config.topic.toLowerCase().includes('resume');

    // Auto-detect coding language from resume skills when in Resume-Based mode (or when no language was explicitly chosen)
    const effectiveLanguage =
      hasResume && (isResumeMode || !config.programmingLanguage)
        ? detectPrimaryLanguageFromResume(config.structuredResume, config.resumeText)
        : config.programmingLanguage;

    const fullConfig: InterviewConfig = {
      topic: config.topic,
      difficulty: config.difficulty || 'intermediate',
      durationMinutes: config.durationMinutes || 30,
      mode: config.mode || 'technical',
      programmingLanguage: effectiveLanguage,
      resumeText: config.resumeText,
      structuredResume: config.structuredResume ?? null,
      jobDescription: config.jobDescription,
      focusAreas: config.focusAreas,
      focusSections: config.focusSections,
    };

    const state = createInterviewState(fullConfig);

    // When a resume is provided, generate a tailored question plan grounded strictly in the resume
    if (hasResume && (isResumeMode || fullConfig.mode === 'full')) {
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
