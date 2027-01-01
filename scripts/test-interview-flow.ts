/**
 * End-to-end flow tests for the Veyrivo strict 5-stage interview engine.
 *
 * Run with:
 *   npx tsc scripts/test-interview-flow.ts --outDir .test-build --module commonjs --moduleResolution node --target ES2020 --esModuleInterop --skipLibCheck
 *   node .test-build/scripts/test-interview-flow.js
 */

import assert from 'node:assert/strict';
import type { AICompletionOptions, AIProvider, AICompletionResult } from '../src/lib/ai/provider';
import {
  buildQuestionPlan,
  ensureStagedPlan,
  getStageCounts,
  getStarterTemplateForLanguage,
  getActiveQuestion,
  topicToSections,
  formatCodingDisplayTextForLanguage,
  sectionForCodingLanguage,
  type PlannedQuestion,
} from '../src/lib/interview/question-bank';
import { hasSubstantiveCode } from '../src/lib/code/code-analysis';
import {
  createInterviewState,
  generateGreeting,
  generateResumeQuestionPlan,
  normalizeInterviewState,
  processConversation,
  type AnswerEvaluation,
  type InterviewConfig,
  type InterviewState,
} from '../src/lib/interview/engine';
import {
  buildKnowledgePromptBlock,
  resolveTopicPacks,
  getCodingQuestionById,
  getSystemDesignQuestionById,
  renderCodingStarter,
} from '../src/lib/interview/knowledge';
import { CODING_BANK } from '../src/lib/interview/knowledge-coding';
import { SYSTEM_DESIGN_BANK } from '../src/lib/interview/knowledge-design';
import {
  ALL_STAGE_SEQUENCE,
  QUESTION_STAGE_SEQUENCE,
  inferQuestionStage,
  type QuestionStage,
} from '../src/lib/interview/knowledge-types';
import { formatTextForSpeech, splitTextIntoSpeechChunks } from '../src/lib/interview/speech-pronunciation';
import {
  buildGestureBeats,
  buildSpeechPlan,
  classifySpeechIntent,
  sampleGestureBeats,
  wordToVisemeTokens,
} from '../src/lib/avatar/visemes';
import { decodeWordTimings } from '../src/lib/avatar/tts-timing';

// ─────────────────────────────────────────────────────────────────────────────
// Mock AI Provider
// ─────────────────────────────────────────────────────────────────────────────

type EvalReply =
  | 'pass'
  | 'fail'
  | 'throw'
  | AnswerEvaluation
  | string; // raw content

const PASS_EVAL: AnswerEvaluation = {
  accuracy: 9,
  relevance: 9,
  completeness: 9,
  communication: 9,
  strengths: ['Explained the mechanism accurately with a concrete example'],
  weaknesses: [],
  followUpNeeded: false,
  followUpReason: '',
  recommendedDifficulty: 'intermediate',
  feedback: 'Strong, accurate answer.',
};

const FAIL_EVAL: AnswerEvaluation = {
  accuracy: 4,
  relevance: 5,
  completeness: 3,
  communication: 6,
  strengths: ['Mentioned the general idea'],
  weaknesses: ['Missed the key mechanism and trade-offs'],
  followUpNeeded: true,
  followUpReason: 'Explain the core mechanism',
  recommendedDifficulty: 'intermediate',
  feedback: 'Partially correct but misses the core mechanism.',
};

class MockProvider implements AIProvider {
  name = 'mock';
  optionsLog: AICompletionOptions[] = [];
  systemLog: string[] = [];
  userLog: string[] = [];
  evalQueue: EvalReply[] = [];
  defaultEval: EvalReply = 'pass';
  resumeQuestions: Array<Record<string, unknown>> = [];
  /** If true, the interviewer model deliberately returns an illegal nextPhase to prove the engine ignores it. */
  returnWrongNextPhase = true;

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    this.optionsLog.push(options);
    const sys = options.messages.find((m) => m.role === 'system')?.content ?? '';
    const user = options.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
    this.systemLog.push(sys);
    this.userLog.push(user);

    // 1. Answer evaluator
    if (sys.includes('rigorous expert technical interview evaluator')) {
      const reply = this.evalQueue.length > 0 ? this.evalQueue.shift()! : this.defaultEval;
      if (reply === 'throw') throw new Error('Simulated evaluator outage');
      if (typeof reply === 'string') {
        if (reply === 'pass') return { content: JSON.stringify(PASS_EVAL) };
        if (reply === 'fail') return { content: JSON.stringify(FAIL_EVAL) };
        return { content: reply };
      }
      return { content: JSON.stringify(reply) };
    }

    // 2. Resume-tailored plan generator
    if (sys.includes('Generate realistic questions grounded in the candidate resume and job description')) {
      return { content: JSON.stringify({ questions: this.resumeQuestions }) };
    }

    // 3. Greeting / plain-text calls
    if (!options.jsonMode) {
      return {
        content:
          "Hello! Welcome to Veyrivo AI. I'm ZenNat, your AI interviewer for today. We'll go through an introduction, technical questions, a coding test, system design, and a short conclusion. How are you doing today?",
      };
    }

    // 4. Interviewer turn (JSON)
    const required = sys.match(/Required "nextPhase": "([a-z_]+)"/);
    const promptMatch = sys.match(/^- Prompt: (.+)$/m);
    const hasActiveQuestion = sys.includes('ACTIVE SCHEDULED QUESTION') && !sys.includes('ACTIVE SCHEDULED QUESTION: none');
    const targetPrompt = hasActiveQuestion && promptMatch ? promptMatch[1].trim() : null;
    const finalNextPhase = required ? required[1] : 'introduction';
    const nextPhase = this.returnWrongNextPhase ? 'done' : finalNextPhase;

    // Deliberately include a question whenever an active question was supplied.
    const response = targetPrompt
      ? `Thanks for that. Let's continue with the next scheduled question: ${targetPrompt} Can you walk me through your reasoning?`
      : 'Thank you for your time today. That wraps up our session, and your detailed report is being prepared now.';

    return {
      content: JSON.stringify({
        intent: targetPrompt ? 'answer' : 'goodbye',
        action: targetPrompt ? 'ask_technical' : 'goodbye',
        response,
        nextPhase,
        technicalQuestion: targetPrompt,
      }),
    };
  }

  evalCallCount(): number {
    return this.systemLog.filter((s) => s.includes('rigorous expert technical interview evaluator')).length;
  }

  interviewerPrompts(): string[] {
    return this.systemLog.filter((s) => s.includes('You are ZenNat') && s.includes('YOUR TASK THIS TURN'));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers / tiny test runner
// ─────────────────────────────────────────────────────────────────────────────

const results: { name: string; ok: boolean; error?: string }[] = [];

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.stack || err.message : String(err);
    results.push({ name, ok: false, error: msg });
    console.log(`FAIL  ${name}`);
    console.log(
      msg
        .split('\n')
        .slice(0, 6)
        .map((l) => `      ${l}`)
        .join('\n')
    );
  }
}

function baseConfig(overrides: Partial<InterviewConfig> = {}): InterviewConfig {
  return {
    topic: 'Node.js',
    difficulty: 'intermediate',
    durationMinutes: 30,
    mode: 'technical',
    programmingLanguage: 'javascript',
    ...overrides,
  };
}

async function begin(provider: MockProvider, config: InterviewConfig): Promise<InterviewState> {
  const state = createInterviewState(config);
  const greeting = await generateGreeting(provider, state);
  assert.equal(greeting.updatedState.phase, 'introduction');
  assert.equal(greeting.updatedState.questionAsked, false);
  const { updatedState } = await processConversation(
    provider,
    greeting.updatedState,
    "Hi ZenNat, I'm doing well and ready to begin."
  );
  assert.equal(updatedState.phase, 'introduction', 'greeting reply must not skip the introduction');
  assert.equal(updatedState.questionAsked, true, 'introduction question must have been asked');
  return updatedState;
}

/** Drive a fresh interview from the introduction question to the first question of `targetStage`. */
async function advanceToStage(
  provider: MockProvider,
  config: InterviewConfig,
  targetStage: QuestionStage
): Promise<InterviewState> {
  let state = await begin(provider, config);
  if (targetStage === 'introduction') return state;

  const introAnswer =
    "My name is Alex and I'm a software engineer with four years of experience building backend services and data pipelines.";
  state = (await processConversation(provider, state, introAnswer)).updatedState;
  assert.equal(state.phase, 'technical');

  let guard = 0;
  while (state.phase !== targetStage && guard < 20) {
    guard += 1;
    assert.ok(state.currentQuestion, `expected an active question while advancing (currently ${state.phase})`);
    const res = await processConversation(
      provider,
      state,
      'I would explain the mechanism step by step, cover the main trade-offs, and give a concrete example from production.'
    );
    state = res.updatedState;
    assert.notEqual(state.phase, 'done', 'interview finished while advancing to target stage');
  }
  assert.equal(state.phase, targetStage, `expected to reach ${targetStage}`);
  assert.equal(state.questionPlan[state.currentQuestionIndex].stage, targetStage);
  return state;
}

const stageRank: Record<string, number> = {
  introduction: 0,
  technical: 1,
  coding: 2,
  system_design: 3,
  conclusion: 4,
  done: 5,
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Knowledge base & question bank tests
// ─────────────────────────────────────────────────────────────────────────────

async function runPlanTests() {
  await test('stage counts scale with duration and always include every stage', () => {
    assert.deepEqual(getStageCounts(15), { introduction: 1, technical: 1, coding: 1, system_design: 1 });
    assert.deepEqual(getStageCounts(30), { introduction: 1, technical: 2, coding: 1, system_design: 1 });
    assert.deepEqual(getStageCounts(45), { introduction: 1, technical: 2, coding: 2, system_design: 1 });
    assert.deepEqual(getStageCounts(60), { introduction: 1, technical: 3, coding: 2, system_design: 2 });
    assert.deepEqual(getStageCounts(120), { introduction: 1, technical: 3, coding: 2, system_design: 2 });
  });

  await test('knowledge banks are well-formed and starters are TODO stubs only', () => {
    const ids = new Set<string>();
    for (const q of CODING_BANK) {
      assert.ok(!ids.has(q.id), `duplicate coding id ${q.id}`);
      ids.add(q.id);
      assert.ok(q.answerPoints.length > 0, `${q.id} has no answerPoints`);
      assert.ok(q.hints.length > 0, `${q.id} has no hints`);
      assert.ok(q.prompt.trim().length > 10, `${q.id} prompt too short`);
      assert.ok(q.displayText.trim().length > 20, `${q.id} displayText too short`);

      if (q.fixedLanguage === 'sql') {
        const sqlStarter = renderCodingStarter(q, 'sql');
        assert.match(sqlStarter, /TODO/i, `${q.id} SQL starter must contain TODO`);
        assert.ok(!/\bJOIN\b|\bGROUP\s+BY\b/i.test(sqlStarter.replace(/--.*$/gm, '')), `${q.id} SQL starter looks like a solution`);
      } else {
        for (const lang of ['javascript', 'python', 'typescript', 'java', 'cpp', 'c', 'go']) {
          const starter = renderCodingStarter(q, lang);
          assert.match(starter, /TODO/i, `${q.id} ${lang} starter must contain TODO`);
        }
        assert.ok(q.defaultLanguage || q.starterByLang, `${q.id} has no language metadata`);
      }
    }

    const designIds = new Set<string>();
    for (const q of SYSTEM_DESIGN_BANK) {
      assert.ok(!designIds.has(q.id), `duplicate design id ${q.id}`);
      designIds.add(q.id);
      assert.ok(q.blueprint.length >= 3, `${q.id} blueprint too thin`);
      assert.ok(q.followUps.length >= 2, `${q.id} needs follow-ups`);
      assert.ok(q.displayText.trim().length > 40, `${q.id} displayText too short`);
    }
  });

  await test('topic packs resolve correctly for every covered domain', () => {
    const expects: Array<[string, string]> = [
      ['Node.js', 'nodejs'],
      ['Backend Development', 'nodejs'],
      ['React and TypeScript', 'react'],
      ['TypeScript', 'typescript'],
      ['JavaScript closures', 'javascript'],
      ['Python', 'python'],
      ['Java', 'java'],
      ['C++', 'cpp'],
      ['C programming', 'c'],
      ['Golang', 'golang'],
      ['Data Structures and Algorithms', 'dsa'],
      ['PostgreSQL', 'sql'],
      ['Operating Systems', 'os'],
      ['Computer Networks', 'networks'],
      ['Cloud and DevOps', 'cloud'],
      ['Machine Learning', 'ml'],
      ['Behavioral interview', 'behavioral'],
      ['System Design', 'system_design'],
    ];
    for (const [topic, expectedKey] of expects) {
      const packs = resolveTopicPacks({ topic, mode: 'technical', programmingLanguage: 'javascript' });
      assert.ok(packs.length > 0, `no packs resolved for ${topic}`);
      if (expectedKey === 'javascript' || expectedKey === 'python') {
        // language pack may come after a more specific topic match if the alias collides;
        // it must at least be present.
        assert.ok(packs.some((p) => p.key === expectedKey), `${topic} -> expected pack ${expectedKey}, got ${packs.map((p) => p.key).join(',')}`);
      } else {
        assert.equal(packs[0].key, expectedKey, `${topic} -> expected first pack ${expectedKey}, got ${packs.map((p) => p.key).join(',')}`);
      }
    }

    const cpp = resolveTopicPacks({ topic: 'C++', mode: 'technical' });
    assert.equal(cpp[0].key, 'cpp');
    const cOnly = resolveTopicPacks({ topic: 'C', mode: 'technical' });
    assert.equal(cOnly[0].key, 'c');

    const unknown = resolveTopicPacks({ topic: 'Underwater Basket Weaving', mode: 'technical' });
    assert.equal(unknown[0].key, 'dsa');
    assert.equal(unknown[1].key, 'system_design');
    const unknownWithLang = resolveTopicPacks({ topic: 'Underwater Basket Weaving', mode: 'technical', programmingLanguage: 'javascript' });
    assert.equal(unknownWithLang[0].key, 'dsa');
    assert.equal(unknownWithLang[1].key, 'system_design');
    assert.ok(unknownWithLang.some((p) => p.key === 'javascript'), 'unknown topic should still include the preferred coding language');

    const focus = resolveTopicPacks({ topic: 'Node.js', mode: 'technical', focusSections: ['react'] });
    assert.ok(focus.some((p) => p.key === 'react'), 'focus sections must pull in their pack');

    const modeDesign = resolveTopicPacks({ topic: 'Kafka', mode: 'system_design' });
    assert.equal(modeDesign[0].key, 'system_design');

    const mlPacks = resolveTopicPacks({ topic: 'Machine Learning', mode: 'technical', programmingLanguage: 'python' });
    assert.ok(mlPacks.some((p) => p.key === 'python'), 'ML interview should include the Python pack');
  });

  await test('knowledge prompt block includes curated guidance and respects maxChars', () => {
    const packs = resolveTopicPacks({ topic: 'Node.js', mode: 'technical', programmingLanguage: 'javascript' });
    const block = buildKnowledgePromptBlock(packs);
    assert.match(block, /CURATED EXPERT KNOWLEDGE FOR THIS INTERVIEW/);
    assert.match(block, /Node\.js & Backend Engineering/);
    assert.match(block, /Common candidate mistakes to catch/);

    const truncated = buildKnowledgePromptBlock(packs, { maxChars: 500 });
    assert.ok(truncated.length <= 520, `truncated block too long: ${truncated.length}`);
    assert.match(truncated, /truncated/);
  });

  await test('every topic/duration builds a strictly staged plan with valid TODO starters', () => {
    const subjects: Array<{ topic: string; lang: string }> = [
      { topic: 'Node.js', lang: 'javascript' },
      { topic: 'React', lang: 'javascript' },
      { topic: 'TypeScript', lang: 'typescript' },
      { topic: 'Python', lang: 'python' },
      { topic: 'Java', lang: 'java' },
      { topic: 'C', lang: 'c' },
      { topic: 'C++', lang: 'cpp' },
      { topic: 'Go', lang: 'go' },
      { topic: 'DSA', lang: 'python' },
      { topic: 'SQL', lang: 'sql' },
      { topic: 'Operating Systems', lang: 'c' },
      { topic: 'Computer Networks', lang: 'python' },
      { topic: 'System Design', lang: 'javascript' },
      { topic: 'Cloud & DevOps', lang: 'javascript' },
      { topic: 'Machine Learning', lang: 'python' },
      { topic: 'Behavioral', lang: 'javascript' },
      { topic: 'Backend Development', lang: 'node' },
      { topic: 'Underwater Basket Weaving', lang: 'javascript' },
      { topic: 'Node.js', lang: 'rust' },
      { topic: 'Node.js', lang: 'csharp' },
    ];
    const difficultyTitles = new Set<string>();

    for (const { topic, lang } of subjects) {
      for (const duration of [15, 30, 45, 60]) {
        const counts = getStageCounts(duration);
        const label = `${topic}/${lang}/${duration}min`;
        const plan = buildQuestionPlan({
          topic,
          mode: 'technical',
          difficulty: 'intermediate',
          programmingLanguage: lang,
          durationMinutes: duration,
        });
        const expectedStages: QuestionStage[] = QUESTION_STAGE_SEQUENCE.flatMap((s) =>
          Array.from({ length: counts[s] }, () => s)
        );
        assert.deepEqual(
          plan.map((q) => q.stage),
          expectedStages,
          `${label}: wrong stage sequence`
        );
        assert.equal(plan.length, expectedStages.length, `${label}: wrong total count`);
        assert.equal(new Set(plan.map((q) => q.id)).size, plan.length, `${label}: duplicate ids`);

        for (const q of plan) {
          assert.ok(q.title.trim(), `${label}: missing title`);
          assert.ok(q.prompt.trim(), `${label}: missing prompt for ${q.id}`);
          assert.ok(q.displayText.trim(), `${label}: missing displayText for ${q.id}`);
          assert.ok((q.knowledgePoints?.length ?? 0) > 0, `${label}: missing knowledge points for ${q.id}`);

          if (q.stage === 'coding') {
            assert.ok(q.type === 'coding' || q.type === 'sql', `${label}: bad coding type ${q.type}`);
            assert.ok(q.starterCode && /TODO/i.test(q.starterCode), `${label}: starter missing TODO for ${q.id}`);
            assert.ok(q.language, `${label}: missing language for ${q.id}`);
            if (lang === 'sql' || topic === 'SQL') {
              assert.equal(q.type, 'sql', `${label}: SQL interview must use SQL coding question`);
              assert.equal(q.language, 'sql');
            }
            if (q.difficulty) {
              assert.ok(['easy', 'medium', 'hard'].includes(q.difficulty), `${label}: bad difficulty ${q.difficulty}`);
            }
          }
          if (q.stage === 'system_design') {
            assert.equal(q.type, 'system_design', `${label}: design question has wrong type`);
            assert.ok((q.knowledgePoints?.length ?? 0) >= 3, `${label}: thin design blueprint for ${q.id}`);
          }
          if (q.stage === 'technical') {
            assert.equal(q.type, 'conceptual', `${label}: technical question should be conceptual`);
          }
        }

        if (duration === 30 && lang === 'javascript') {
          for (const q of plan) {
            if (q.stage === 'technical' || q.stage === 'system_design') difficultyTitles.add(q.title);
          }
        }
      }
    }

    // The knowledge base should yield varied, topic-specific questions rather than one generic pool.
    assert.ok(difficultyTitles.size >= 15, `expected diverse topic questions, got only ${difficultyTitles.size}`);

    // Topic relevance spot checks.
    const nodePlan = buildQuestionPlan({ topic: 'Node.js', mode: 'technical', difficulty: 'intermediate', programmingLanguage: 'javascript', durationMinutes: 60 });
    const nodeTech = nodePlan.filter((q) => q.stage === 'technical');
    assert.ok(nodeTech.length === 3);
    assert.ok(nodeTech.some((q) => /event loop|stream|eventemitter|cluster|libuv|node/i.test(q.title + q.prompt)), 'Node.js technical questions should be Node-specific');

    const pyPlan = buildQuestionPlan({ topic: 'Python', mode: 'technical', difficulty: 'intermediate', programmingLanguage: 'python', durationMinutes: 30 });
    const pyTech = pyPlan.filter((q) => q.stage === 'technical');
    assert.ok(pyTech.some((q) => /python|gil|generator|decorator|list|dict|asyncio|iterator/i.test(q.title + q.prompt)), 'Python technical questions should be Python-specific');

    const sqlPlan = buildQuestionPlan({ topic: 'SQL', mode: 'technical', difficulty: 'intermediate', programmingLanguage: 'sql', durationMinutes: 45 });
    assert.equal(sqlPlan.filter((q) => q.stage === 'coding').length, 2);
    assert.ok(sqlPlan.filter((q) => q.stage === 'coding').every((q) => q.type === 'sql' && q.language === 'sql'));
    assert.ok(sqlPlan.filter((q) => q.stage === 'technical').some((q) => /join|null|index|transaction|window|normaliz/i.test(q.title + q.prompt)), 'SQL technical questions should be SQL-specific');

    const mlPlan = buildQuestionPlan({ topic: 'Machine Learning', mode: 'technical', difficulty: 'advanced', programmingLanguage: 'python', durationMinutes: 30 });
    assert.ok(mlPlan.filter((q) => q.stage === 'technical').some((q) => /overfit|bias|variance|metric|class imbalance|rag|llm|drift|deep learning/i.test(q.title + q.prompt)), 'ML technical questions should be ML-specific');
  });

  await test('maxQuestions trims extras without ever removing a stage', () => {
    const plan = buildQuestionPlan({
      topic: 'Node.js',
      mode: 'technical',
      difficulty: 'intermediate',
      programmingLanguage: 'javascript',
      durationMinutes: 60,
      maxQuestions: 4,
    });
    assert.equal(plan.length, 4);
    assert.deepEqual(plan.map((q) => q.stage), ['introduction', 'technical', 'coding', 'system_design']);

    const plan5 = buildQuestionPlan({
      topic: 'Node.js',
      mode: 'technical',
      difficulty: 'intermediate',
      programmingLanguage: 'javascript',
      durationMinutes: 60,
      maxQuestions: 5,
    });
    assert.equal(plan5.length, 5);
    assert.deepEqual(plan5.map((q) => q.stage), ['introduction', 'technical', 'technical', 'coding', 'system_design']);
    assert.equal(plan5.filter((q) => q.stage === 'technical').length, 2);
    assert.equal(plan5.filter((q) => q.stage === 'coding').length, 1);
  });

  await test('ensureStagedPlan repairs legacy/unordered plans and strips unsafe starters', () => {
    const config = {
      topic: 'Node.js',
      mode: 'technical',
      difficulty: 'intermediate',
      programmingLanguage: 'javascript',
      durationMinutes: 30,
    };
    const legacy = [
      {
        id: 'legacy-coding',
        section: 'dsa',
        type: 'coding',
        title: 'Legacy Two Sum',
        prompt: 'Write two sum',
        displayText: 'Write two sum',
        difficulty: 'medium',
        starterCode: 'function twoSum(nums, target) {\n  return [0, 1];\n}',
      },
      {
        id: 'legacy-tech',
        section: 'dsa',
        type: 'conceptual',
        title: 'Legacy Big O',
        prompt: 'Explain Big O',
        displayText: 'Explain Big O',
        difficulty: 'medium',
      },
      {
        id: 'legacy-design',
        section: 'system_design',
        type: 'system_design',
        title: 'Legacy Design',
        prompt: 'Design a legacy system',
        displayText: 'Design a legacy system',
        difficulty: 'medium',
      },
      {
        id: 'legacy-extra-tech',
        section: 'behavioral',
        type: 'conceptual',
        title: 'Legacy Extra Tech',
        prompt: 'Tell me about a conflict',
        displayText: 'Tell me about a conflict',
        difficulty: 'medium',
      },
      {
        id: 'legacy-extra-tech-2',
        section: 'behavioral',
        type: 'conceptual',
        title: 'Legacy Extra Tech 2',
        prompt: 'Tell me about failure',
        displayText: 'Tell me about failure',
        difficulty: 'medium',
      },
      {
        id: 'legacy-extra-tech-3',
        section: 'behavioral',
        type: 'conceptual',
        title: 'Legacy Extra Tech 3',
        prompt: 'Tell me about ownership',
        displayText: 'Tell me about ownership',
        difficulty: 'medium',
      },
    ] as PlannedQuestion[];

    const plan = ensureStagedPlan(legacy, config);
    assert.deepEqual(plan.map((q) => q.stage), ['introduction', 'technical', 'technical', 'coding', 'system_design']);
    assert.equal(new Set(plan.map((q) => q.id)).size, plan.length);

    // Existing, correctly staged/legacy-inferable questions are preserved in their stage buckets.
    const tech = plan.filter((q) => q.stage === 'technical');
    assert.equal(tech[0].id, 'legacy-tech');
    assert.equal(tech[0].title, 'Legacy Big O');
    assert.equal(plan.filter((q) => q.stage === 'coding')[0].id, 'legacy-coding');
    assert.equal(plan.filter((q) => q.stage === 'system_design')[0].id, 'legacy-design');

    // Coding starter that looked like a solution was replaced with a TODO stub.
    const coding = plan.find((q) => q.id === 'legacy-coding')!;
    assert.match(coding.starterCode || '', /TODO/i);
    assert.ok(!(coding.starterCode || '').includes('return [0, 1]'), 'solution-like starter must not survive');

    // The injected introduction is a valid staged question.
    assert.equal(plan[0].stage, 'introduction');
    assert.ok(plan[0].prompt.length > 10);
  });

  await test('database-backed SQL coding questions use the seeded schema and TODO starter', () => {
    const sqlQuestions = CODING_BANK.filter((q) => q.fixedLanguage === 'sql');
    assert.ok(sqlQuestions.length >= 3, 'expected several SQL coding questions');
    for (const q of sqlQuestions) {
      assert.equal(getCodingQuestionById(q.id), q);
      assert.match(q.displayText, /employees|customers|orders|departments/i);
      const starter = renderCodingStarter(q, 'sql');
      assert.match(starter, /TODO/i);
    }
    assert.ok(getSystemDesignQuestionById(SYSTEM_DESIGN_BANK[1].id));
    assert.equal(getCodingQuestionById('does-not-exist'), undefined);
  });

  await test('starter template helper returns a TODO stub for arbitrary legacy questions', () => {
    for (const lang of ['javascript', 'python', 'typescript', 'java', 'cpp', 'c', 'go', 'rust', 'csharp', 'sql']) {
      const q: PlannedQuestion = {
        id: 'brand-new-question',
        section: 'dsa',
        type: lang === 'sql' ? 'sql' : 'coding',
        title: 'Brand New Problem',
        prompt: 'Solve it',
        displayText: 'Solve it',
        language: lang,
      };
      const starter = getStarterTemplateForLanguage(q, lang);
      assert.match(starter, /TODO/i, `fallback starter for ${lang} must include TODO`);
    }
  });

  await test('question-bank helpers keep their public behavior', () => {
    const plan = buildQuestionPlan({
      topic: 'Node.js',
      mode: 'technical',
      difficulty: 'intermediate',
      programmingLanguage: 'javascript',
      durationMinutes: 30,
    });
    assert.equal(getActiveQuestion(plan, 0)?.stage, 'introduction');
    assert.equal(getActiveQuestion(plan, plan.length - 1)?.stage, 'system_design');
    assert.equal(getActiveQuestion(plan, plan.length), null, 'past-the-end index must return null (no plan[0] fallback)');
    assert.equal(getActiveQuestion(plan, -1), null);
    assert.equal(getActiveQuestion([], 0), null);

    const sections = topicToSections('Node.js', 'technical');
    assert.ok(sections.includes('nodejs'));
    assert.ok(sections.includes('system_design'));

    for (const q of plan) {
      if (q.stage) assert.equal(inferQuestionStage(q), q.stage);
    }
    assert.deepEqual(ALL_STAGE_SEQUENCE, ['introduction', 'technical', 'coding', 'system_design', 'conclusion']);
  });

  await test('staged coding questions keep the selected language across starter, label and section', () => {
    const plan = ensureStagedPlan(
      [
        {
          id: 'py-question',
          section: 'python',
          type: 'coding',
          title: 'Two Sum',
          prompt: 'Write two sum',
          displayText: 'Write two sum\n\nLanguage: python',
          difficulty: 'medium',
          language: 'python',
          starterCode: 'def two_sum(nums, target):\n    # TODO: implement\n    pass\n',
        },
      ] as PlannedQuestion[],
      {
        topic: 'Node.js',
        mode: 'technical',
        difficulty: 'intermediate',
        programmingLanguage: 'javascript',
        durationMinutes: 15,
      }
    );
    const coding = plan.find((q) => q.id === 'py-question')!;
    assert.equal(coding.language, 'javascript');
    assert.equal(coding.section, sectionForCodingLanguage('javascript'));
    assert.match(coding.starterCode || '', /TODO/i);
    assert.ok(!/def two_sum/.test(coding.starterCode || ''), 'python starter must not survive when JavaScript is selected');
    assert.match(coding.displayText, /Language: javascript/);
    assert.ok(!/Language: python/.test(coding.displayText), 'question text must show the selected language');

    const mismatched: PlannedQuestion = {
      id: 'mismatch-legacy',
      section: 'python',
      type: 'coding',
      title: 'Mismatch',
      prompt: 'Solve it',
      displayText: 'Solve it',
      language: 'python',
      starterCode: '# TODO: solve\ndef solve():\n    pass\n',
    };
    const jsStarter = getStarterTemplateForLanguage(mismatched, 'javascript');
    assert.match(jsStarter, /TODO/i);
    assert.ok(!/def solve\(/.test(jsStarter), 'starter must be regenerated in the requested language');

    assert.equal(formatCodingDisplayTextForLanguage('Implement it', 'python'), 'Implement it\n\nLanguage: python');
    assert.equal(
      formatCodingDisplayTextForLanguage('Implement it\nLanguage: javascript', 'python'),
      'Implement it\nLanguage: python'
    );
  });

  await test('code analysis distinguishes real implementations from TODO starter skeletons', () => {
    assert.equal(hasSubstantiveCode('# TODO: implement\ndef solve():\n    pass\n'), false);
    assert.equal(hasSubstantiveCode('function twoSum(nums, target) {\n  // TODO\n  return null;\n}'), false);
    assert.equal(hasSubstantiveCode('SELECT 1 AS todo;'), false);
    assert.equal(hasSubstantiveCode(''), false);
    assert.equal(
      hasSubstantiveCode(
        'function twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const diff = target - nums[i];\n    if (seen.has(diff)) return [seen.get(diff), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}'
      ),
      true
    );
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Engine flow tests
// ─────────────────────────────────────────────────────────────────────────────

async function runFlowTests() {
  await test('full 30-min interview follows introduction -> technical -> coding -> system_design -> conclusion -> done', async () => {
    const provider = new MockProvider();
    const state0 = createInterviewState(baseConfig());
    const plan = state0.questionPlan;
    assert.deepEqual(plan.map((q) => q.stage), ['introduction', 'technical', 'technical', 'coding', 'system_design']);

    const greeting = await generateGreeting(provider, state0);
    assert.equal(greeting.updatedState.phase, 'introduction');
    assert.equal(greeting.updatedState.questionAsked, false);
    assert.equal(greeting.updatedState.currentQuestionIndex, 0);

    // Greeting reply -> introduction question is asked. Mock intentionally returns nextPhase "done".
    let res: { aiResponse: string; updatedState: InterviewState; evaluation?: AnswerEvaluation } = await processConversation(
      provider,
      greeting.updatedState,
      "Hi ZenNat, I'm doing well and ready to begin."
    );
    let state: InterviewState = res.updatedState;
    assert.equal(state.phase, 'introduction', 'engine must ignore illegal nextPhase from the model');
    assert.equal(state.currentQuestionIndex, 0);
    assert.equal(state.questionAsked, true);
    assert.equal(state.solvedQuestionIds.includes('stage-intro'), false);
    assert.match(res.aiResponse, /\?/);

    // Answer the introduction -> first technical question is asked in the same turn.
    res = await processConversation(
      provider,
      state,
      "My name is Priya and I'm a backend engineer with four years of experience building Node.js APIs, event-driven services and PostgreSQL-backed systems."
    );
    state = res.updatedState;
    assert.equal(state.phase, 'technical');
    assert.equal(state.currentQuestionIndex, 1);
    assert.equal(state.questionPlan[state.currentQuestionIndex].stage, 'technical');
    assert.equal(state.questionAsked, true);
    assert.equal(state.candidateName, 'Priya');
    assert.equal(state.solvedQuestionIds.includes('stage-intro'), true, 'introduction should be marked complete after transition');

    const observedPhases: string[] = ['introduction', 'technical'];
    let guard = 0;
    while (state.phase !== 'conclusion' && guard < 12) {
      guard += 1;
      assert.ok(state.currentQuestion, 'must have an active question before the conclusion');
      const active: PlannedQuestion = state.questionPlan[state.currentQuestionIndex];
      assert.equal(String(active.stage), String(state.phase), 'active question stage must match the current stage');
      assert.equal(state.questionAsked, true, 'active question must be marked asked');

      const answer =
        'Let me explain the mechanism, walk through a concrete example, and call out the main trade-offs and edge cases.';
      const turn = await processConversation(provider, state, answer);
      state = turn.updatedState;
      assert.ok(turn.aiResponse.length > 0);
      observedPhases.push(state.phase);
    }

    assert.deepEqual(observedPhases, ['introduction', 'technical', 'technical', 'coding', 'system_design', 'conclusion']);

    // Every stage was visited in order, none skipped, none revisited.
    const ranks = observedPhases.map((p) => stageRank[p]);
    for (let i = 1; i < ranks.length; i++) {
      assert.ok(ranks[i] >= ranks[i - 1], `phases must never move backwards: ${observedPhases.join(' -> ')}`);
      assert.ok(ranks[i] - ranks[i - 1] <= 1, `phase skipped a stage: ${observedPhases.join(' -> ')}`);
    }
    for (const stage of QUESTION_STAGE_SEQUENCE) {
      assert.ok(observedPhases.includes(stage), `stage ${stage} was skipped`);
    }
    assert.ok(observedPhases.includes('conclusion'));

    // Conclusion state.
    assert.equal(state.phase, 'conclusion');
    assert.equal(state.currentQuestionIndex, plan.length);
    assert.equal(state.currentQuestion, null);
    assert.equal(state.lastAskedQuestion, null);
    assert.equal(state.questionAsked, false);
    assert.equal(state.solvedQuestionIds.includes(plan[plan.length - 1].id), true);

    // Evaluations are only recorded for real answers (2 technical + 1 coding + 1 design = 4).
    assert.equal(state.questionsAsked.length, 4);
    assert.equal(state.questionsAsked.every((q) => q.evaluation.accuracy === 9), true);
    assert.equal(state.solvedQuestionIds.length, plan.length);
    assert.equal(provider.evalCallCount(), 4);

    // Verify the prompts that drove the flow included the curated knowledge and strict stage task.
    const prompts = provider.interviewerPrompts();
    // 6 interviewer turns so far: greeting reply, intro answer, 2 technical, 1 coding, 1 design -> conclusion.
    assert.equal(prompts.length, 6, 'expected one interviewer prompt per completed turn');
    assert.ok(prompts.some((p) => p.includes('CURATED EXPERT KNOWLEDGE FOR THIS INTERVIEW')), 'knowledge block must be injected');
    assert.ok(prompts.some((p) => p.includes('Node.js & Backend Engineering')), 'Node.js pack must be injected for Node.js interview');
    assert.ok(prompts.some((p) => p.includes('STRICT 5-STAGE INTERVIEW FLOW')));
    assert.ok(prompts.some((p) => p.includes('Required "nextPhase": "introduction"')));
    assert.ok(prompts.some((p) => p.includes('Required "nextPhase": "technical"')));
    assert.ok(prompts.some((p) => p.includes('Required "nextPhase": "coding"')));
    assert.ok(prompts.some((p) => p.includes('Required "nextPhase": "system_design"')));
    assert.ok(prompts.some((p) => p.includes('Required "nextPhase": "conclusion"')));
    assert.ok(prompts.some((p) => p.includes('Current stage for this response: CODING TEST (step 3 of 5)')));
    assert.ok(prompts.some((p) => p.includes('Current stage for this response: SYSTEM DESIGN (step 4 of 5)')));
    assert.ok(prompts.some((p) => p.includes('Reference answer points / expected reasoning')));
    assert.ok(prompts.some((p) => p.includes('give your FINAL CONCLUSION')));

    // Evaluator prompt must receive reference answer points for the active question.
    const evalPrompts = provider.systemLog.filter((s) => s.includes('rigorous expert technical interview evaluator'));
    assert.equal(evalPrompts.length, 4);
    const evalUsers = provider.optionsLog
      .filter((o) => (o.messages[0]?.content ?? '').includes('rigorous expert technical interview evaluator'))
      .map((o) => o.messages.find((m) => m.role === 'user')?.content ?? '');
    assert.ok(evalUsers.some((u) => u.includes('REFERENCE ANSWER POINTS')), 'evaluator must receive reference answer points');
    assert.ok(evalUsers.some((u) => u.includes('Interview Stage: Coding Test')), 'coding answer must be evaluated as coding');
    assert.ok(evalUsers.some((u) => u.includes('Interview Stage: System Design')), 'design answer must be evaluated as system design');

    // Final candidate message -> warm goodbye and done.
    const finalTurn = await processConversation(provider, state, 'Thanks ZenNat, I have no final questions.');
    state = finalTurn.updatedState;
    assert.equal(state.phase, 'done');
    assert.equal(state.currentQuestionIndex, plan.length);
    assert.equal(state.currentQuestion, null);
    assert.equal(state.questionAsked, false);
    assert.ok(finalTurn.aiResponse.length > 0);
    assert.equal(provider.interviewerPrompts().length, 7, 'final goodbye turn must also be an interviewer prompt');
    const lastPrompt = provider.interviewerPrompts().at(-1)!;
    assert.ok(lastPrompt.includes('Required "nextPhase": "done"'));
    assert.ok(lastPrompt.includes('say a clear goodbye'));

    // A late message after done must not reopen the interview or throw.
    const afterDone = await processConversation(provider, state, 'Actually one more question please.');
    assert.equal(afterDone.updatedState.phase, 'done');
    assert.equal(afterDone.updatedState.currentQuestionIndex, plan.length);
  });

  await test('resume-interview flow (60 min) includes two coding and two design questions in order', async () => {
    const provider = new MockProvider();
    provider.resumeQuestions = [
      { id: 'r-intro', stage: 'introduction', section: 'introduction', type: 'conceptual', title: 'Resume Intro', prompt: 'Walk me through your resume.', displayText: 'Walk me through your resume.' },
      { id: 'r-tech-1', stage: 'technical', section: 'python', type: 'conceptual', title: 'Python API Caching', prompt: 'How would you cache responses in your FastAPI project?', displayText: 'How would you cache responses in your FastAPI project?' },
      { id: 'r-tech-2', stage: 'technical', section: 'sql', type: 'conceptual', title: 'Resume SQL Indexes', prompt: 'How did you index your orders table?', displayText: 'How did you index your orders table?' },
      { id: 'r-tech-3', stage: 'technical', section: 'cloud', type: 'conceptual', title: 'AWS Deployment', prompt: 'Describe your deployment pipeline.', displayText: 'Describe your deployment pipeline.' },
      { id: 'r-code-1', stage: 'coding', section: 'python', type: 'coding', title: 'Resume Coding 1', prompt: 'Implement an LRU cache.', displayText: 'Implement an LRU cache.', language: 'python' },
      { id: 'r-code-2', stage: 'coding', section: 'sql', type: 'sql', title: 'Resume SQL Coding', prompt: 'Write a SQL query for top customers.', displayText: 'Write a SQL query for top customers.', language: 'sql' },
      { id: 'r-design-1', stage: 'system_design', section: 'system_design', type: 'system_design', title: 'Scale their API', prompt: 'How would you scale your API to 10k RPS?', displayText: 'How would you scale your API to 10k RPS?' },
      { id: 'r-design-2', stage: 'system_design', section: 'system_design', type: 'system_design', title: 'Design their pipeline', prompt: 'Design the ingestion pipeline.', displayText: 'Design the ingestion pipeline.' },
    ];
    const config = baseConfig({
      topic: 'Resume-Based',
      mode: 'resume',
      durationMinutes: 60,
      programmingLanguage: 'python',
      resumeText:
        'Priya Sharma\nSenior Backend Engineer\nSkills: Python, FastAPI, PostgreSQL, AWS, Docker, Redis.\nExperience: Built order APIs at Acme Corp handling 2M requests/day and reduced p95 latency by 40%.',
      jobDescription:
        'Senior Backend Engineer at Acme Corp. Requirements: Python, FastAPI, PostgreSQL, Redis, AWS, Docker. Design high-throughput order APIs and event-driven pipelines.',
    });

    // generateResumeQuestionPlan should accept the AI's questions and enforce the stage order/counts.
    const generated = await generateResumeQuestionPlan(provider, config);
    assert.deepEqual(
      generated.map((q) => q.stage),
      ['introduction', 'technical', 'technical', 'technical', 'coding', 'coding', 'system_design', 'system_design']
    );
    const codeQs = generated.filter((q) => q.stage === 'coding');
    assert.equal(codeQs.length, 2);
    assert.ok(codeQs.every((q) => /TODO/i.test(q.starterCode || '')), 'AI resume coding starters must be TODO stubs');
    assert.equal(codeQs.find((q) => q.id === 'r-code-1')?.language, 'python');
    assert.equal(codeQs.find((q) => q.id === 'r-code-2')?.type, 'sql');
    const planPrompt = provider.userLog.find((u) => u.includes('creating a tailored interview question plan')) || '';
    assert.ok(planPrompt.includes('STRICT 5-STAGE PLAN'));
    assert.ok(planPrompt.includes('"stage": "introduction" | "technical" | "coding" | "system_design"'));
    assert.ok(planPrompt.includes('exactly 2 coding question(s)'));
    assert.ok(planPrompt.includes('AND the target job description'), 'plan prompt must combine resume + JD');
    assert.ok(planPrompt.includes('TARGET ROLE / JOB DESCRIPTION'), 'plan prompt must include JD block');
    assert.ok(planPrompt.includes('Senior Backend Engineer at Acme Corp'), 'plan prompt must include pasted JD text');
    assert.ok(planPrompt.includes('gap-probing question'), 'plan prompt must handle JD requirements missing from resume');

    // Drive the resume plan end-to-end.
    const state0 = createInterviewState(config);
    state0.questionPlan = generated;
    state0.currentQuestion = generated[0].prompt;
    const greeting = await generateGreeting(provider, state0);
    assert.ok(greeting.greeting.includes('ZenNat'), 'greeting must introduce ZenNat');
    const greetingPrompt = provider.userLog.find((u) => u.includes('opening a') && u.includes('interview')) || '';
    assert.ok(greetingPrompt.includes('ZenNat'));
    assert.ok(greetingPrompt.includes('both their resume and the job description'));
    assert.ok(greetingPrompt.includes('Senior Backend Engineer at Acme Corp'));
    let state = (await processConversation(provider, greeting.updatedState, "Hi ZenNat, I'm doing well and ready to begin.")).updatedState;
    assert.equal(state.phase, 'introduction');
    state = (await processConversation(provider, state, "I'm Priya, a senior backend engineer with six years of Python and FastAPI experience.")).updatedState;
    assert.equal(state.phase, 'technical');

    const observed: string[] = ['introduction', 'technical'];
    let guard = 0;
    while (state.phase !== 'conclusion' && guard < 20) {
      guard += 1;
      const turn = await processConversation(provider, state, 'I would explain the mechanism, trade-offs, and a production example.');
      state = turn.updatedState;
      observed.push(state.phase);
    }
    assert.deepEqual(observed, [
      'introduction',
      'technical',
      'technical',
      'technical',
      'coding',
      'coding',
      'system_design',
      'system_design',
      'conclusion',
    ]);
    assert.equal(state.currentQuestionIndex, generated.length);
    assert.equal(state.questionsAsked.length, 7);
  });

  await test('interview prompts combine resume + job description grounding with ZenNat identity', async () => {
    const provider = new MockProvider();
    const config = baseConfig({
      topic: 'Resume-Based',
      mode: 'resume',
      durationMinutes: 30,
      programmingLanguage: 'python',
      resumeText:
        'Priya Sharma\nSkills: Python, FastAPI, PostgreSQL.\nBuilt an order API at Acme Corp reducing p95 latency by 40%.',
      jobDescription:
        'Senior Backend Engineer at Globex. Must design high-throughput payment APIs with FastAPI, PostgreSQL and Redis.',
    });
    const state = createInterviewState(config);
    const greeting = await generateGreeting(provider, state);
    assert.ok(greeting.greeting.includes('ZenNat'));
    assert.ok(!/Sarah|Jenkins/i.test(greeting.greeting), 'legacy interviewer name must not appear');

    const greetingPrompt = provider.userLog.find((u) => u.includes('opening a') && u.includes('interview')) || '';
    assert.ok(greetingPrompt.includes('both their resume and the job description'));
    assert.ok(greetingPrompt.includes('Globex'));

    const res = await processConversation(provider, greeting.updatedState, "Hi ZenNat, I'm doing well and ready to begin.");
    const prompts = provider.interviewerPrompts();
    assert.ok(prompts.length > 0, 'interviewer system prompt should be captured');
    const system = prompts[prompts.length - 1];
    assert.ok(system.includes('You are ZenNat'));
    assert.ok(system.includes('CANDIDATE RESUME'));
    assert.ok(system.includes('TARGET ROLE / JOB DESCRIPTION'));
    assert.ok(system.includes('Globex'), 'JD content must reach the interviewer prompt');
    assert.ok(system.includes('payment APIs'), 'JD responsibilities must reach the interviewer prompt');
    assert.ok(system.includes('FastAPI'));
    assert.ok(system.includes('RESUME & JOB-DESCRIPTION GROUNDING INSTRUCTIONS'));
    assert.ok(!/Sarah Jenkins/i.test(system), 'legacy interviewer name must not appear');
    assert.equal(res.updatedState.phase, 'introduction');
  });

  await test('greeting fallback uses ZenNat and mentions resume + job description', async () => {
    const provider = new MockProvider();
    provider.complete = async () => {
      throw new Error('provider offline');
    };
    const config = baseConfig({
      topic: 'Resume-Based',
      mode: 'resume',
      durationMinutes: 30,
      resumeText:
        'Priya Sharma\nSkills: Python, FastAPI, PostgreSQL.\nBuilt order APIs at Acme Corp handling 2M requests/day.',
      jobDescription:
        'Senior Backend Engineer at Globex. Requirements: Python, FastAPI, PostgreSQL, Redis, AWS.',
    });
    const { greeting } = await generateGreeting(provider, createInterviewState(config));
    assert.ok(greeting.includes('ZenNat'), 'fallback greeting must introduce ZenNat');
    assert.ok(/resume and the job description/i.test(greeting), 'fallback greeting must mention both inputs');
    assert.ok(!/Sarah|Jenkins/i.test(greeting));
  });

  await test('speech pronunciation normalizes ZenNat and technical terms into speakable chunks', () => {
    const spoken = formatTextForSpeech(
      'Hi, I am ZenNat. I use FastAPI, PostgreSQL, and O(n log n) algorithms.'
    );
    assert.ok(spoken.includes('Zen Nat'), spoken);
    assert.ok(spoken.includes('Fast A P I'), spoken);
    assert.ok(spoken.includes('Postgres Q L'), spoken);
    assert.ok(spoken.includes('O of n log n'), spoken);
    assert.ok(!/Sarah|Jenkins/i.test(spoken), 'legacy name must not appear in spoken text');
    const chunks = splitTextIntoSpeechChunks(
      'First sentence is here. Second sentence is a bit longer. Third one closes it.',
      30
    );
    assert.ok(chunks.length >= 2);
    assert.ok(chunks.every((chunk) => chunk.length <= 40));
  });

  await test('avatar speech plan turns word timings into ordered viseme cues', () => {
    const words = [
      { text: 'Hello', offsetMs: 100, durationMs: 520 },
      { text: 'ZenNat', offsetMs: 760, durationMs: 480 },
      { text: 'how', offsetMs: 1420, durationMs: 180 },
      { text: 'are', offsetMs: 1600, durationMs: 140 },
      { text: 'you?', offsetMs: 1740, durationMs: 260 },
    ];
    const plan = buildSpeechPlan('Hello ZenNat how are you?', { wordTimings: words });
    assert.equal(plan.intent, 'question');
    assert.ok(plan.cues.length >= 8, 'expected a viseme cue per sound');
    for (let i = 0; i < plan.cues.length; i += 1) {
      const cue = plan.cues[i];
      const word = words[cue.wordIndex];
      assert.ok(cue.startMs >= word.offsetMs - 0.01, 'cue starts inside its word window');
      assert.ok(cue.endMs <= word.offsetMs + word.durationMs + 0.01, 'cue ends inside its word window');
      if (i > 0) assert.ok(cue.startMs >= plan.cues[i - 1].startMs);
    }
    // Pauses between words must not emit mouth movement cues.
    const gapCue = plan.cues.find((c) => c.startMs > 620 && c.startMs < 760);
    assert.equal(gapCue, undefined);
    // Fallback timings still cover every spoken word when the engine gives none.
    const fallback = buildSpeechPlan('Great answer, thank you.', { durationMs: 2400 });
    assert.equal(fallback.words.length, 4);
    assert.ok(fallback.cues.every((c) => c.endMs <= fallback.durationMs));
  });

  await test('avatar intents and gestures vary by sentence purpose instead of looping', () => {
    assert.equal(classifySpeechIntent("Hello! I'm ZenNat, your interviewer today."), 'greeting');
    assert.equal(classifySpeechIntent('Can you explain how a hash map works?'), 'question');
    assert.equal(classifySpeechIntent("That's correct, nice work."), 'affirmation');
    assert.equal(classifySpeechIntent('The key point is the time complexity trade-off.'), 'emphasis');
    assert.equal(classifySpeechIntent('Thank you for your time. That wraps up our interview.'), 'closing');
    assert.equal(classifySpeechIntent('Let me explain with an example.'), 'explanation');

    const greeting = buildGestureBeats('greeting', 0, 2600);
    assert.deepEqual(greeting.map((b) => b.pose), ['greet', 'explain']);

    const longA = buildGestureBeats('explanation', 0, 7000).map((b) => b.pose);
    const longB = buildGestureBeats('explanation', 1, 7000).map((b) => b.pose);
    assert.ok(longA.length >= 3 && new Set(longA).size >= 2, 'long explanations should use several gestures');
    assert.notDeepEqual(longA, longB, 'consecutive explanations should not repeat the same sequence');
    assert.equal(sampleGestureBeats(buildGestureBeats('question', 0, 1800), 900).pose, 'ask');

    const pauseTokens = wordToVisemeTokens('Pause');
    assert.ok(pauseTokens.some((t) => t.viseme === 'M'), 'P closes the lips');
    assert.ok(pauseTokens.some((t) => t.viseme === 'OH'), 'au vowel rounds the mouth');
    assert.ok(wordToVisemeTokens('cat').some((t) => t.viseme === 'AA'), 'short a opens the mouth');
  });

  await test('avatar word-timing header decoder accepts backend payloads', () => {
    const words = [
      { text: 'Hello', offsetMs: 100, durationMs: 528.8 },
      { text: 'ZenNat', offsetMs: 640, durationMs: 300 },
    ];
    const base64 = Buffer.from(JSON.stringify(words), 'utf8').toString('base64');
    assert.deepEqual(decodeWordTimings(base64), words);
    assert.deepEqual(decodeWordTimings('not-valid-base64!'), []);
    assert.deepEqual(decodeWordTimings(null), []);
  });

  await test('low time jumps to the conclusion; time up goes straight to done', async () => {
    const provider = new MockProvider();
    let state = await advanceToStage(provider, baseConfig(), 'technical');
    const evalBefore = provider.evalCallCount();

    // 30 seconds left -> wrap up with conclusion (no evaluation, no new question).
    let res = await processConversation(provider, state, 'Let me answer this question in detail...', 30);
    state = res.updatedState;
    assert.equal(state.phase, 'conclusion');
    assert.equal(state.currentQuestionIndex, state.questionPlan.length);
    assert.equal(state.questionAsked, false);
    assert.equal(state.currentQuestion, null);
    assert.equal(provider.evalCallCount(), evalBefore, 'low-time conclusion must not run an evaluation');
    assert.ok(res.aiResponse.length > 0);
    assert.match(provider.interviewerPrompts().at(-1)!, /TIME STATUS: FINAL MINUTE/);

    // 0 seconds left -> final goodbye / done.
    res = await processConversation(provider, state, 'Thanks for everything.', 0);
    state = res.updatedState;
    assert.equal(state.phase, 'done');
    assert.equal(state.currentQuestionIndex, state.questionPlan.length);
    assert.match(provider.interviewerPrompts().at(-1)!, /TIME STATUS: TIME IS UP/);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('Required "nextPhase": "done"'));
  });

  await test('"I don\'t know" gives an easier retry once, then advances; clarifications and skips behave', async () => {
    const provider = new MockProvider();
    let state = await advanceToStage(provider, baseConfig(), 'technical');
    assert.equal(state.currentQuestionIndex, 1);
    assert.equal(state.questionPlan[state.currentQuestionIndex].stage, 'technical');

    // Clarifying question -> stay on same question, no evaluation, attempts unchanged.
    let res = await processConversation(provider, state, 'Can you clarify what the question is asking?');
    state = res.updatedState;
    assert.equal(state.phase, 'technical');
    assert.equal(state.currentQuestionIndex, 1);
    assert.equal(state.questionAsked, true);
    assert.equal(state.attemptsOnCurrentQuestion, 0);
    assert.equal(provider.evalCallCount(), 0);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('Required "nextPhase": "technical"'));

    // First "I don't know" -> retry on the same question with an easier probe.
    res = await processConversation(provider, state, "I don't know");
    state = res.updatedState;
    assert.equal(state.phase, 'technical');
    assert.equal(state.currentQuestionIndex, 1);
    assert.equal(state.questionAsked, true);
    assert.equal(state.attemptsOnCurrentQuestion, 1);
    assert.equal(provider.evalCallCount(), 0);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('do not know the answer to the active question'));

    // Second "I don't know" -> advance to the next scheduled question (still technical).
    res = await processConversation(provider, state, 'I have no idea');
    state = res.updatedState;
    assert.equal(state.phase, 'technical');
    assert.equal(state.currentQuestionIndex, 2);
    assert.equal(state.questionAsked, true);
    assert.equal(state.attemptsOnCurrentQuestion, 0);
    assert.equal(provider.evalCallCount(), 0);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('still is not sure about the previous question'));

    // Skip -> moves into the coding stage (cannot jump stages; it is the next scheduled question).
    res = await processConversation(provider, state, 'skip this question');
    state = res.updatedState;
    assert.equal(state.phase, 'coding');
    assert.equal(state.currentQuestionIndex, 3);
    assert.equal(state.currentQuestionIndex, 3);
    assert.equal(state.questionPlan[state.currentQuestionIndex].stage, 'coding');
    assert.equal(state.questionAsked, true);
    assert.equal(state.attemptsOnCurrentQuestion, 0);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('Required "nextPhase": "coding"'));

    // Skip coding -> system design.
    res = await processConversation(provider, state, "Let's move on");
    state = res.updatedState;
    assert.equal(state.phase, 'system_design');
    assert.equal(state.currentQuestionIndex, 4);
    assert.equal(state.questionPlan[state.currentQuestionIndex].stage, 'system_design');

    // Skip design -> conclusion (no more questions).
    res = await processConversation(provider, state, 'skip');
    state = res.updatedState;
    assert.equal(state.phase, 'conclusion');
    assert.equal(state.currentQuestionIndex, state.questionPlan.length);
    assert.equal(state.questionAsked, false);
    assert.equal(provider.evalCallCount(), 0);
  });

  await test('failed coding evaluation stays on the question, never marks it solved, and forces advance after 3 attempts', async () => {
    const provider = new MockProvider();
    provider.evalQueue = ['pass', 'fail', 'fail', 'fail', 'pass'];
    let state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
    // 15-min plan: [intro, technical, coding, system_design]. Answer technical -> coding.
    let res = await processConversation(provider, state, 'A complete answer covering mechanism and trade-offs.');
    state = res.updatedState;
    assert.equal(state.phase, 'coding');
    assert.equal(state.currentQuestionIndex, 2);
    const codingId = state.questionPlan[2].id;
    assert.equal(state.solvedQuestionIds.includes(codingId), false, 'coding must not be marked solved before evaluation');

    // Attempt 1 fails -> stay, attempts = 1.
    res = await processConversation(provider, state, 'My code attempt 1');
    state = res.updatedState;
    assert.equal(state.phase, 'coding');
    assert.equal(state.currentQuestionIndex, 2);
    assert.equal(state.attemptsOnCurrentQuestion, 1);
    assert.equal(state.solvedQuestionIds.includes(codingId), false);
    assert.equal(state.questionsAsked.length, 2);

    // Attempt 2 fails -> stay, attempts = 2.
    res = await processConversation(provider, state, 'My code attempt 2');
    state = res.updatedState;
    assert.equal(state.phase, 'coding');
    assert.equal(state.currentQuestionIndex, 2);
    assert.equal(state.attemptsOnCurrentQuestion, 2);
    assert.equal(state.solvedQuestionIds.includes(codingId), false);

    // Attempt 3 fails -> forced advance to system design, still not solved.
    res = await processConversation(provider, state, 'My code attempt 3');
    state = res.updatedState;
    assert.equal(state.phase, 'system_design');
    assert.equal(state.currentQuestionIndex, 3);
    assert.equal(state.questionPlan[3].stage, 'system_design');
    assert.equal(state.attemptsOnCurrentQuestion, 0);
    assert.equal(state.solvedQuestionIds.includes(codingId), false, 'failed question must never be marked solved');
    assert.equal(state.questionsAsked.length, 4);
    assert.equal(state.questionsAsked.filter((q) => q.evaluation.accuracy === 4).length, 3);
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('Required "nextPhase": "system_design"'));

    // Final design answer passes -> conclusion.
    res = await processConversation(provider, state, 'A thorough design with QPS estimates, data model, caching and failure handling.');
    state = res.updatedState;
    assert.equal(state.phase, 'conclusion');
    assert.equal(state.solvedQuestionIds.includes(codingId), false);
    assert.equal(state.solvedQuestionIds.includes(state.questionPlan[3].id), true);
  });

  await test('evaluator outage still progresses after bounded attempts and never crashes', async () => {
    const provider = new MockProvider();
    provider.defaultEval = 'throw';
    // The engine logs evaluator failures via console.error; keep test output clean.
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      let state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
      // Answer technical 3 times while the evaluator throws -> follow-up, follow-up, forced advance to coding.
      let res = await processConversation(provider, state, 'First attempt with a real explanation.');
      state = res.updatedState;
      assert.equal(state.phase, 'technical');
      assert.equal(state.attemptsOnCurrentQuestion, 1);
      res = await processConversation(provider, state, 'Second attempt.');
      state = res.updatedState;
      assert.equal(state.phase, 'technical');
      assert.equal(state.attemptsOnCurrentQuestion, 2);
      res = await processConversation(provider, state, 'Third attempt.');
      state = res.updatedState;
      assert.equal(state.phase, 'coding');
      assert.equal(state.currentQuestionIndex, 2);
      assert.equal(state.attemptsOnCurrentQuestion, 0);
      assert.equal(state.questionsAsked.length, 0);
    } finally {
      console.error = originalConsoleError;
    }
  });

  await test('legacy phases and unstaged plans normalize into the strict format', async () => {
    const config = baseConfig({ durationMinutes: 30 });
    const base = createInterviewState(config);

    const legacyPhase = (phase: string): InterviewState => ({ ...base, phase: phase as InterviewState['phase'] });
    assert.equal(normalizeInterviewState(legacyPhase('greeting')).phase, 'introduction');
    assert.equal(normalizeInterviewState(legacyPhase('formality')).phase, 'introduction');
    assert.equal(normalizeInterviewState(legacyPhase('intro')).phase, 'introduction');
    assert.equal(normalizeInterviewState(legacyPhase('warmup')).phase, 'introduction');
    assert.equal(normalizeInterviewState(legacyPhase('main')).phase, 'technical');
    assert.equal(normalizeInterviewState(legacyPhase('technical')).phase, 'technical');
    assert.equal(normalizeInterviewState(legacyPhase('closing')).phase, 'conclusion');
    assert.equal(normalizeInterviewState(legacyPhase('system_design')).phase, 'system_design');
    assert.equal(normalizeInterviewState(legacyPhase('done')).phase, 'done');
    assert.equal(normalizeInterviewState(legacyPhase('nonsense')).phase, 'introduction');

    // Legacy state: phase "main", plan with two legacy questions (no stage fields), missing new fields.
    const legacyState = {
      ...base,
      phase: 'main',
      questionPlan: [
        {
          id: 'old-coding',
          section: 'dsa',
          type: 'coding',
          title: 'Old Coding',
          prompt: 'Write two sum',
          displayText: 'Write two sum',
          difficulty: 'medium',
        },
        {
          id: 'old-tech',
          section: 'dsa',
          type: 'conceptual',
          title: 'Old Technical',
          prompt: 'Explain hash maps',
          displayText: 'Explain hash maps',
          difficulty: 'medium',
        },
      ],
      currentQuestionIndex: 0,
      currentQuestion: 'Write two sum',
      lastAskedQuestion: 'Write two sum',
    } as unknown as InterviewState;
    delete (legacyState as Partial<InterviewState>).questionAsked;
    delete (legacyState as Partial<InterviewState>).attemptsOnCurrentQuestion;

    const normalized = normalizeInterviewState(legacyState);
    assert.equal(normalized.phase, 'technical');
    assert.deepEqual(normalized.questionPlan.map((q) => q.stage), ['introduction', 'technical', 'technical', 'coding', 'system_design']);
    assert.equal(normalized.currentQuestionIndex, 1);
    assert.equal(normalized.questionPlan[normalized.currentQuestionIndex].id, 'old-tech');
    assert.equal(normalized.questionAsked, true);
    assert.equal(normalized.attemptsOnCurrentQuestion, 0);
    assert.equal(normalized.currentQuestion, 'Explain hash maps');
    assert.ok(normalized.questionPlan.find((q) => q.id === 'old-coding')!.starterCode);

    // Legacy closing state -> conclusion with no active question.
    const closing = normalizeInterviewState({ ...legacyState, phase: 'closing' } as unknown as InterviewState);
    assert.equal(closing.phase, 'conclusion');
    assert.equal(closing.currentQuestionIndex, closing.questionPlan.length);
    assert.equal(closing.currentQuestion, null);
    assert.equal(closing.questionAsked, false);

    // Legacy introduction state resets to the start.
    const intro = normalizeInterviewState({ ...legacyState, phase: 'warmup' } as unknown as InterviewState);
    assert.equal(intro.phase, 'introduction');
    assert.equal(intro.currentQuestionIndex, 0);
    assert.equal(intro.questionAsked, false);

    // Running a turn on normalized legacy state still advances correctly.
    const provider = new MockProvider();
    const res = await processConversation(
      provider,
      normalized,
      'A strong answer covering hash collisions, load factor, and resizing.'
    );
    assert.equal(res.updatedState.questionPlan[res.updatedState.currentQuestionIndex].stage, 'technical');
  });

  await test('introduction does not advance on filler/small talk and does advance on a real intro', async () => {
    const provider = new MockProvider();
    const greeting = await generateGreeting(provider, createInterviewState(baseConfig()));
    let state = greeting.updatedState;

    // Simple filler -> still asks the introduction question.
    let res = await processConversation(provider, state, 'ok');
    state = res.updatedState;
    assert.equal(state.phase, 'introduction');
    assert.equal(state.questionAsked, true);
    assert.equal(state.currentQuestionIndex, 0);

    // Short "I'm ready" after the intro question -> stay on introduction.
    res = await processConversation(provider, state, "I'm ready");
    state = res.updatedState;
    assert.equal(state.phase, 'introduction');
    assert.equal(state.currentQuestionIndex, 0);
    assert.equal(state.questionAsked, true);

    // Actual introduction -> technical stage.
    res = await processConversation(
      provider,
      state,
      "I'm a frontend engineer with three years of experience building React and TypeScript applications at a fintech startup."
    );
    state = res.updatedState;
    assert.equal(state.phase, 'technical');
    assert.equal(state.questionPlan[state.currentQuestionIndex].stage, 'technical');

    // Skipping the introduction is allowed and also lands on technical (not coding/design).
    const provider2 = new MockProvider();
    const g2 = await generateGreeting(provider2, createInterviewState(baseConfig()));
    const skipRes = await processConversation(provider2, g2.updatedState, 'skip');
    assert.equal(skipRes.updatedState.phase, 'technical');
    assert.equal(skipRes.updatedState.questionPlan[skipRes.updatedState.currentQuestionIndex].stage, 'technical');
    assert.equal(skipRes.updatedState.solvedQuestionIds.includes('stage-intro'), true);
  });

  await test('candidate language switch during the interview updates the coding language config', async () => {
    const provider = new MockProvider();
    let state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
    const res = await processConversation(provider, state, 'Actually, can we switch to Python for the coding part?');
    state = res.updatedState;
    assert.equal(state.config.programmingLanguage, 'python');
    // Prompt for the turn should tell the model the preferred coding language is Python.
    assert.ok(provider.interviewerPrompts().at(-1)!.includes('Preferred Coding Language: python'));
  });

  await test('malformed interviewer JSON falls back to a plain retry and still advances the state machine', async () => {
    const provider = new MockProvider();
    // Return garbage for the first interviewer JSON call after the greeting, then behave normally.
    let garbageReturned = false;
    const originalComplete = provider.complete.bind(provider);
    provider.complete = async (options: AICompletionOptions) => {
      const sys = options.messages.find((m) => m.role === 'system')?.content ?? '';
      if (!garbageReturned && options.jsonMode && sys.includes('YOUR TASK THIS TURN')) {
        garbageReturned = true;
        provider.optionsLog.push(options);
        provider.systemLog.push(sys);
        provider.userLog.push(options.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n'));
        return { content: 'not-json-at-all' };
      }
      return originalComplete(options);
    };
    const greeting = await generateGreeting(provider, createInterviewState(baseConfig()));
    const res = await processConversation(provider, greeting.updatedState, "Hi ZenNat, I'm doing well and ready to begin.");
    assert.equal(res.updatedState.phase, 'introduction');
    assert.ok(res.aiResponse.length > 0, 'fallback response must be spoken');
  });

  await test('submitting code asks the candidate to explain their own program before advancing', async () => {
    const provider = new MockProvider();
    let state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
    let res = await processConversation(provider, state, 'A complete answer covering mechanism and trade-offs.');
    state = res.updatedState;
    assert.equal(state.phase, 'coding');
    assert.equal(state.currentQuestionIndex, 2);
    const codingId = state.questionPlan[2].id;

    const code =
      'function twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const diff = target - nums[i];\n    if (seen.has(diff)) return [seen.get(diff), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}';
    const codeContext = {
      questionId: codingId,
      language: 'javascript',
      code,
      output: '[0, 1]',
      status: 'success',
    };

    res = await processConversation(provider, state, 'I finished my solution.', undefined, {
      ...codeContext,
      submitted: true,
    });
    state = res.updatedState;

    assert.equal(state.phase, 'coding', 'must stay on coding while asking about the submitted program');
    assert.equal(state.currentQuestionIndex, 2);
    assert.equal(state.attemptsOnCurrentQuestion, 0);
    assert.equal(state.solvedQuestionIds.includes(codingId), false, 'not solved until the explanation is evaluated');
    assert.ok(state.codeExplanationAskedIds?.includes(codingId));

    const reviewPrompt = provider.interviewerPrompts().at(-1)!;
    assert.ok(reviewPrompt.includes('CODE UNDER REVIEW'), 'interviewer must see the submitted program');
    assert.ok(reviewPrompt.includes('twoSum'), 'interviewer must see the actual function name');
    assert.ok(reviewPrompt.includes('(action: "code_review")'), 'must use the code-understanding action');
    assert.ok(
      reviewPrompt.includes('why they chose that approach') ||
        reviewPrompt.includes('complexity') ||
        reviewPrompt.includes('edge case'),
      'interviewer must be instructed to probe implementation understanding'
    );
    assert.ok(
      provider.userLog.some(
        (u) => u.includes('SUBMITTED CODE / PROGRAM UNDER DISCUSSION') && u.includes('twoSum')
      ),
      'evaluator must also see the submitted code'
    );

    // Candidate explains the code correctly -> passes and advances to system design.
    res = await processConversation(
      provider,
      state,
      'I used a hash map of value to index so each complement lookup is O(1), giving O(n) time and O(n) space. The empty-result return handles inputs with no pair.',
      undefined,
      { ...codeContext, submitted: false }
    );
    state = res.updatedState;
    assert.equal(state.phase, 'system_design');
    assert.equal(state.currentQuestionIndex, 3);
    assert.equal(state.solvedQuestionIds.includes(codingId), true);
  });

  await test('evaluator accepts descriptive or numeric-string scores without defaulting to 5', async () => {
    const provider = new MockProvider();
    const state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
    provider.evalQueue.push(
      JSON.stringify({
        accuracy: 'partial',
        relevance: 'high',
        completeness: '7/10',
        communication: 'good',
        strengths: ['Named the main mechanism'],
        weaknesses: ['Omitted the trade-off'],
        followUpNeeded: true,
        followUpReason: 'Explain the trade-off',
        recommendedDifficulty: 'intermediate',
        feedback: 'Partially correct answer.',
      })
    );
    const res = await processConversation(
      provider,
      state,
      'I would describe the mechanism and where it applies in this scenario in detail.'
    );
    assert.ok(res.evaluation, 'evaluation should be returned');
    assert.equal(res.evaluation!.accuracy, 5);
    assert.equal(res.evaluation!.relevance, 8);
    assert.equal(res.evaluation!.completeness, 7);
    assert.equal(res.evaluation!.communication, 7);
  });

  await test('full interview (60 min) includes SQL queries and database schema design', () => {
    const plan = buildQuestionPlan({
      topic: 'Full-Stack Engineering',
      mode: 'full',
      difficulty: 'intermediate',
      programmingLanguage: 'javascript',
      durationMinutes: 60,
    });
    const hasSqlTechnical = plan.some((q) => q.stage === 'technical' && q.section === 'sql');
    const hasSqlCoding = plan.some((q) => q.stage === 'coding' && q.type === 'sql' && q.language === 'sql');
    const hasDbDesign = plan.some((q) => q.stage === 'system_design' && q.id === 'sd-saas-db');
    assert.ok(hasSqlTechnical, 'full interview should include a SQL/DBMS technical question');
    assert.ok(hasSqlCoding, 'full interview (60 min) should include a SQL query coding challenge');
    assert.ok(hasDbDesign, 'full interview (60 min) should include database schema design');
  });

  await test('conversational candidate questions are answered without failing the active question', async () => {
    const provider = new MockProvider();
    let state = await advanceToStage(provider, baseConfig({ durationMinutes: 15 }), 'technical');
    const beforeIndex = state.currentQuestionIndex;
    const res = await processConversation(
      provider,
      state,
      'By the way, how many questions are left in this round?'
    );
    state = res.updatedState;
    assert.equal(res.evaluation, undefined, 'conversational question should not be scored as a wrong answer');
    assert.equal(state.phase, 'technical');
    assert.equal(state.currentQuestionIndex, beforeIndex);
    assert.ok(
      provider.systemLog[provider.systemLog.length - 1].includes('Answer their question directly, accurately, and conversationally FIRST'),
      'interviewer prompt should instruct answering the candidate question first'
    );
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  console.log('=== Knowledge & Question Bank Tests ===');
  await runPlanTests();
  console.log('\n=== Interview Engine Flow Tests ===');
  await runFlowTests();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} tests passed.`);
  if (failed.length > 0) {
    console.log('\nFAILED TESTS:');
    for (const f of failed) console.log(`- ${f.name}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
