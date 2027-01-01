// Shared interview knowledge & question types.
// Kept free of runtime dependencies so it can be imported by both client and server code.

export type InterviewStage =
  | 'introduction'
  | 'technical'
  | 'coding'
  | 'system_design'
  | 'conclusion';

/** Stages that actually contain planned questions. */
export type QuestionStage = Exclude<InterviewStage, 'conclusion'>;

export type QuestionSection =
  | 'introduction'
  | 'technical'
  | 'system_design'
  | 'sql'
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'csharp'
  | 'javascript'
  | 'typescript'
  | 'react'
  | 'nodejs'
  | 'golang'
  | 'rust'
  | 'dsa'
  | 'behavioral'
  | 'os'
  | 'networks'
  | 'oop'
  | 'fullstack'
  | 'ml'
  | 'cloud';

export type PlannedQuestionType = 'conceptual' | 'coding' | 'system_design' | 'sql';

export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  description: string;
}

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface PlannedQuestion {
  id: string;
  section: QuestionSection;
  type: PlannedQuestionType;
  title: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  prompt: string;
  /** Shown in the question panel (full text for the candidate). */
  displayText: string;
  language?: string;
  starterCode?: string;
  hints?: string[];
  testCases?: TestCase[];
  examples?: ProblemExample[];
  constraints?: string[];
  schema?: string;
  /** Step in the 5-stage interview flow. */
  stage?: QuestionStage;
  /** Private reference points used by the interviewer / evaluator (never rendered as-is to the candidate). */
  knowledgePoints?: string[];
  /** Targeted follow-up probes the interviewer can use. */
  followUpProbes?: string[];
  /** Extra private context about how this question is graded. */
  interviewerNote?: string;
}

export interface StageMeta {
  id: InterviewStage;
  step: number;
  label: string;
  shortLabel: string;
  description: string;
}

export const QUESTION_STAGE_SEQUENCE: QuestionStage[] = [
  'introduction',
  'technical',
  'coding',
  'system_design',
];

export const ALL_STAGE_SEQUENCE: InterviewStage[] = [
  'introduction',
  'technical',
  'coding',
  'system_design',
  'conclusion',
];

export const INTERVIEW_STAGES: StageMeta[] = [
  {
    id: 'introduction',
    step: 1,
    label: 'Introduction',
    shortLabel: 'Intro',
    description: 'Greeting, background and communication',
  },
  {
    id: 'technical',
    step: 2,
    label: 'Technical Questions',
    shortLabel: 'Technical',
    description: 'Deep topic-focused conceptual questions',
  },
  {
    id: 'coding',
    step: 3,
    label: 'Coding Test',
    shortLabel: 'Coding',
    description: 'Write, run and explain code in the workspace',
  },
  {
    id: 'system_design',
    step: 4,
    label: 'System Design',
    shortLabel: 'Design',
    description: 'Architecture, scaling and trade-offs',
  },
  {
    id: 'conclusion',
    step: 5,
    label: 'Final Conclusion',
    shortLabel: 'Conclusion',
    description: 'Summary, feedback and wrap-up',
  },
];

export function getStageMeta(stage: string): StageMeta | undefined {
  return INTERVIEW_STAGES.find((s) => s.id === stage);
}

export function getStageLabel(stage: string): string {
  return getStageMeta(stage)?.label ?? stage;
}

export function getStageIndex(stage: InterviewStage): number {
  return ALL_STAGE_SEQUENCE.indexOf(stage);
}

export function getNextStage(stage: InterviewStage): InterviewStage {
  const idx = getStageIndex(stage);
  if (idx < 0) return 'introduction';
  return ALL_STAGE_SEQUENCE[Math.min(idx + 1, ALL_STAGE_SEQUENCE.length - 1)];
}

/** Best-effort stage inference for legacy or AI-generated questions missing an explicit stage. */
export function inferQuestionStage(
  q: Pick<PlannedQuestion, 'type' | 'section' | 'stage'>
): QuestionStage {
  if (q.stage && QUESTION_STAGE_SEQUENCE.includes(q.stage)) return q.stage;
  if (q.section === 'introduction') return 'introduction';
  if (q.type === 'coding' || q.type === 'sql') return 'coding';
  if (q.type === 'system_design' || q.section === 'system_design') return 'system_design';
  if (q.section === 'behavioral') return 'technical';
  return 'technical';
}

// ── Knowledge bank types ──────────────────────────────────────────────────────

export interface KnowledgeTechnicalQuestion {
  id: string;
  title: string;
  prompt: string;
  difficulty: 'easy' | 'medium' | 'hard';
  /** Private expected answer points / grading guide. */
  answerPoints: string[];
  /** Smart follow-up probes if the candidate is vague or partially right. */
  followUps: string[];
}

export interface KnowledgeCodingQuestion {
  id: string;
  title: string;
  /** One-line conversational prompt for ZenNat. */
  prompt: string;
  /** Full problem statement shown to the candidate. */
  displayText: string;
  difficulty: 'easy' | 'medium' | 'hard';
  /** Topic pack keys / languages this problem fits. */
  tags: string[];
  /** Default language when none is configured. */
  defaultLanguage?: string;
  /** Canonical camelCase function name used to generate TODO starter stubs. */
  functionName?: string;
  /** Comma-separated parameter names in camelCase. */
  parameters?: string;
  /** Optional explicit starter code per language (always TODO stubs — never solutions). */
  starterByLang?: Record<string, string>;
  /** Fixed language (used for SQL tests). */
  fixedLanguage?: string;
  hints: string[];
  constraints?: string[];
  examples?: ProblemExample[];
  testCases?: TestCase[];
  /** Private reference solution outline, complexity and edge cases. */
  answerPoints: string[];
  /** Private complexity summary for the interviewer. */
  complexity?: string;
  /** SQL schema hint shown when running SQL. */
  schema?: string;
}

export interface KnowledgeSystemDesignQuestion {
  id: string;
  title: string;
  prompt: string;
  displayText: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags?: string[];
  hints: string[];
  constraints?: string[];
  followUps: string[];
  /** Private reference blueprint & trade-offs for the interviewer / evaluator. */
  blueprint: string[];
}

export interface TopicKnowledgePack {
  key: string;
  title: string;
  aliases: string[];
  section: QuestionSection;
  defaultCodingLanguage: string;
  /** Other packs whose knowledge should also be loaded into the AI prompt. */
  relatedPacks?: string[];
  overview: string;
  coreKnowledge: string[];
  commonMistakes: string[];
  technicalQuestions: KnowledgeTechnicalQuestion[];
  codingQuestionIds: string[];
  systemDesignQuestionIds: string[];
}
