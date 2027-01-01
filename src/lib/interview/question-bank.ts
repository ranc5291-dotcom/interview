// Strict staged question-plan builder for the Veyrivo AI interview.
// Every plan follows: introduction -> technical -> coding -> system_design.
// Coding questions are built from the knowledge bank with TODO-only starter stubs.

export type {
  QuestionSection,
  PlannedQuestionType,
  TestCase,
  ProblemExample,
  PlannedQuestion,
  InterviewStage,
  QuestionStage,
  KnowledgeTechnicalQuestion,
  KnowledgeCodingQuestion,
  KnowledgeSystemDesignQuestion,
  TopicKnowledgePack,
} from './knowledge-types';

import {
  QUESTION_STAGE_SEQUENCE,
  inferQuestionStage,
  type PlannedQuestion,
  type QuestionSection,
  type QuestionStage,
} from './knowledge-types';
import {
  CODING_BANK,
  SYSTEM_DESIGN_BANK,
  TOPIC_PACKS,
  getCodingQuestionById,
  getSystemDesignQuestionById,
  getPack,
  normalizeCodingLanguage,
  renderCodingStarter,
  resolveTopicPacks,
} from './knowledge';
import type {
  KnowledgeCodingQuestion,
  KnowledgeSystemDesignQuestion,
  TopicKnowledgePack,
} from './knowledge-types';

// ── Plan configuration & stage counts ────────────────────────────────────────

export interface PlanConfig {
  topic: string;
  mode: string;
  difficulty: string;
  focusSections?: QuestionSection[];
  programmingLanguage?: string;
  durationMinutes?: number;
}

export interface StageCounts {
  introduction: number;
  technical: number;
  coding: number;
  system_design: number;
}

/**
 * How many planned questions each stage receives for a given interview duration.
 * Every stage always gets at least one question.
 */
export function getStageCounts(durationMinutes?: number): StageCounts {
  const d = durationMinutes ?? 30;
  if (d <= 15) return { introduction: 1, technical: 1, coding: 1, system_design: 1 };
  if (d <= 30) return { introduction: 1, technical: 2, coding: 1, system_design: 1 };
  if (d <= 45) return { introduction: 1, technical: 2, coding: 2, system_design: 1 };
  return { introduction: 1, technical: 3, coding: 2, system_design: 2 };
}

export function getTotalPlannedQuestions(durationMinutes?: number): number {
  const c = getStageCounts(durationMinutes);
  return c.introduction + c.technical + c.coding + c.system_design;
}

function normalizeDifficulty(d: string): 'easy' | 'medium' | 'hard' {
  if (d === 'beginner' || d === 'easy') return 'easy';
  if (d === 'advanced' || d === 'hard') return 'hard';
  return 'medium';
}

const LANGUAGE_PACK_KEYS = new Set([
  'python',
  'java',
  'c',
  'cpp',
  'golang',
  'javascript',
  'typescript',
  'react',
  'nodejs',
]);

const SECTION_BY_LANGUAGE: Record<string, QuestionSection> = {
  javascript: 'javascript',
  typescript: 'typescript',
  python: 'python',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  csharp: 'csharp',
  go: 'golang',
  rust: 'rust',
  sql: 'sql',
};

function sectionForLanguage(lang: string): QuestionSection {
  return SECTION_BY_LANGUAGE[normalizeCodingLanguage(lang)] ?? 'javascript';
}

/** Public helper so the workspace can keep the question section/language badge in sync. */
export function sectionForCodingLanguage(lang: string): QuestionSection {
  return sectionForLanguage(lang);
}

/** Best language key for a pack used in coding-question eligibility checks. */
function packLanguage(pack: TopicKnowledgePack): string {
  if (pack.key === 'golang') return 'go';
  if (pack.key === 'nodejs') return 'javascript';
  return normalizeCodingLanguage(pack.defaultCodingLanguage);
}

function codingSupportsLanguage(q: KnowledgeCodingQuestion, langInput: string): boolean {
  const lang = normalizeCodingLanguage(langInput);
  if (lang === 'sql') return q.fixedLanguage === 'sql';
  if (q.fixedLanguage === 'sql') return false;
  return (
    (q.tags || []).includes(lang) ||
    Boolean(q.starterByLang && q.starterByLang[lang]) ||
    normalizeCodingLanguage(q.defaultLanguage) === lang
  );
}

// ── Stage pools ──────────────────────────────────────────────────────────────

export function buildIntroQuestion(config: PlanConfig, candidateName?: string): PlannedQuestion {
  const isResume = config.mode === 'resume';
  const nameHint = candidateName ? ` (${candidateName})` : '';
  const prompt = isResume
    ? `To get us started${nameHint}, I've reviewed your resume. Walk me through your background and the experience or project most relevant to this role.`
    : `To get us started${nameHint}, tell me a bit about yourself — your background, what you're working on right now, and what you'd like to focus on in this ${config.topic} interview.`;
  return {
    id: 'stage-intro',
    section: 'introduction',
    type: 'conceptual',
    title: 'Introduction & Background',
    difficulty: 'easy',
    prompt,
    displayText: isResume
      ? `Introduce yourself and connect your resume to this role.

Cover:
• Your current role or studies and core technical background.
• The project or experience most relevant to ${config.topic}.
• The skills or areas you want to demonstrate today.`
      : `Introduce yourself in about 60–90 seconds.

Cover:
• Your current role or studies and core technical background.
• A project or problem you are proud of.
• Why you are interested in ${config.topic} and what you want to demonstrate today.`,
    stage: 'introduction',
    knowledgePoints: [
      'Listen for a clear, structured 60-90 second narrative: present role -> relevant experience -> why this topic.',
      'Note concrete technologies, projects, scale, and ownership; use them later for personalized follow-ups.',
      'If the candidate is vague, ask one focused follow-up about their most relevant project before moving on.',
    ],
    followUpProbes: [
      'Which of those experiences is most relevant to this role, and why?',
      'What was your specific contribution on that project?',
    ],
    interviewerNote: 'Do not score the introduction as a technical question; use it to personalize later questions.',
  };
}

function buildTechnicalPool(
  packs: TopicKnowledgePack[],
  difficulty: string,
  interleavePacks = false
): PlannedQuestion[] {
  const desired = normalizeDifficulty(difficulty);
  const levelOrder: ('easy' | 'medium' | 'hard')[] = [
    desired,
    ...(['easy', 'medium', 'hard'] as const).filter((l) => l !== desired),
  ];
  const out: PlannedQuestion[] = [];
  const seen = new Set<string>();

  if (interleavePacks && packs.length > 1) {
    // Interleave across packs so full/multi-section interviews cover breadth
    // (e.g., backend + frontend + SQL/DBMS) instead of exhausting only the first pack.
    for (const level of levelOrder) {
      const queues = packs.map((pack) => ({
        pack,
        items: pack.technicalQuestions.filter((q) => q.difficulty === level),
        cursor: 0,
      }));
      let progressed = true;
      while (progressed) {
        progressed = false;
        for (const entry of queues) {
          while (entry.cursor < entry.items.length) {
            const q = entry.items[entry.cursor++];
            if (seen.has(q.id)) continue;
            seen.add(q.id);
            out.push({
              id: q.id,
              section: entry.pack.section,
              type: 'conceptual',
              stage: 'technical',
              title: q.title,
              difficulty: q.difficulty,
              prompt: q.prompt,
              displayText: `${q.prompt}\n\nAnswer in your own words: explain the mechanism, the key trade-offs, and a concrete example where relevant.`,
              knowledgePoints: q.answerPoints,
              followUpProbes: q.followUps,
            });
            progressed = true;
            break;
          }
        }
      }
    }
    return out;
  }

  for (const pack of packs) {
    for (const level of levelOrder) {
      for (const q of pack.technicalQuestions) {
        if (q.difficulty !== level || seen.has(q.id)) continue;
        seen.add(q.id);
        out.push({
          id: q.id,
          section: pack.section,
          type: 'conceptual',
          stage: 'technical',
          title: q.title,
          difficulty: q.difficulty,
          prompt: q.prompt,
          displayText: `${q.prompt}\n\nAnswer in your own words: explain the mechanism, the key trade-offs, and a concrete example where relevant.`,
          knowledgePoints: q.answerPoints,
          followUpProbes: q.followUps,
        });
      }
    }
  }
  return out;
}

function codingQuestionToPlanned(
  q: KnowledgeCodingQuestion,
  pack: TopicKnowledgePack | undefined,
  configLangInput: string | undefined
): PlannedQuestion {
  const configLang = normalizeCodingLanguage(configLangInput);
  const packLang = pack ? packLanguage(pack) : configLang;
  const isSql = q.fixedLanguage === 'sql';
  let chosenLang: string;

  if (isSql) {
    chosenLang = 'sql';
  } else if (configLang && configLang !== 'sql' && codingSupportsLanguage(q, configLang)) {
    chosenLang = configLang;
  } else if (codingSupportsLanguage(q, packLang)) {
    chosenLang = packLang;
  } else if (q.defaultLanguage && codingSupportsLanguage(q, q.defaultLanguage)) {
    chosenLang = normalizeCodingLanguage(q.defaultLanguage);
  } else {
    chosenLang = 'javascript';
  }

  const isLangPack = pack ? LANGUAGE_PACK_KEYS.has(pack.key) : false;
  const section: QuestionSection = isSql
    ? 'sql'
    : isLangPack && pack
      ? pack.section
      : sectionForLanguage(chosenLang);

  const baseText = q.displayText || q.prompt;
  const displayText = `${baseText}\n\nLanguage: ${chosenLang}\nWrite your solution in the code workspace. Starter code contains TODO stubs only.`;

  return {
    id: q.id,
    section,
    type: isSql ? 'sql' : 'coding',
    stage: 'coding',
    title: q.title,
    difficulty: q.difficulty,
    prompt: q.prompt,
    displayText,
    language: chosenLang,
    starterCode: renderCodingStarter(q, chosenLang),
    hints: q.hints,
    testCases: q.testCases,
    examples: q.examples,
    constraints: q.constraints,
    schema: q.schema,
    knowledgePoints: q.answerPoints,
    interviewerNote: q.complexity ? `Reference complexity: ${q.complexity}` : undefined,
  };
}

function buildCodingPool(
  packs: TopicKnowledgePack[],
  programmingLanguage?: string,
  interleavePacks = false
): PlannedQuestion[] {
  const configLang = normalizeCodingLanguage(programmingLanguage);
  const out: PlannedQuestion[] = [];
  const seen = new Set<string>();

  const push = (q: KnowledgeCodingQuestion, pack?: TopicKnowledgePack) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    out.push(codingQuestionToPlanned(q, pack, configLang));
  };

  // A candidate who explicitly codes in SQL gets SQL problems first.
  if (configLang === 'sql') {
    for (const q of CODING_BANK) {
      if (q.fixedLanguage === 'sql') push(q, getPack('sql'));
    }
  }

  if (interleavePacks && packs.length > 1) {
    // Order queues so the primary pack/language takes slot 1, and SQL (when active)
    // takes slot 2 — ensuring 45/60-min full interviews include both code and SQL.
    const orderedPacks =
      configLang !== 'sql' && packs.some((p) => p.key === 'sql')
        ? [
            ...packs.filter((p) => p.key !== 'sql').slice(0, 1),
            ...packs.filter((p) => p.key === 'sql'),
            ...packs.filter((p) => p.key !== 'sql').slice(1),
          ]
        : packs;
    const packQueues = orderedPacks.map((pack) => {
      if (pack.key === 'sql') {
        return {
          pack,
          items: pack.codingQuestionIds
            .map((id) => getCodingQuestionById(id))
            .filter((q): q is KnowledgeCodingQuestion => Boolean(q)),
          cursor: 0,
        };
      }
      const packLang = packLanguage(pack);
      const isLanguagePack = LANGUAGE_PACK_KEYS.has(pack.key);
      const items = pack.codingQuestionIds
        .map((id) => getCodingQuestionById(id))
        .filter((q): q is KnowledgeCodingQuestion => {
          if (!q || q.fixedLanguage === 'sql') return false;
          if (isLanguagePack) {
            return (
              codingSupportsLanguage(q, packLang) ||
              (Boolean(configLang) && configLang !== 'sql' && codingSupportsLanguage(q, configLang))
            );
          }
          return true;
        });
      return { pack, items, cursor: 0 };
    });

    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const entry of packQueues) {
        while (entry.cursor < entry.items.length) {
          const q = entry.items[entry.cursor++];
          if (!seen.has(q.id)) {
            push(q, entry.pack);
            progressed = true;
            break;
          }
        }
      }
    }
  } else {
    for (const pack of packs) {
      if (pack.key === 'sql') {
        for (const id of pack.codingQuestionIds) {
          const q = getCodingQuestionById(id);
          if (q) push(q, pack);
        }
        continue;
      }

      const packLang = packLanguage(pack);
      const isLanguagePack = LANGUAGE_PACK_KEYS.has(pack.key);

      for (const id of pack.codingQuestionIds) {
        const q = getCodingQuestionById(id);
        if (!q || q.fixedLanguage === 'sql' || seen.has(q.id)) continue;
        if (isLanguagePack) {
          const eligible =
            codingSupportsLanguage(q, packLang) ||
            (configLang && configLang !== 'sql' && codingSupportsLanguage(q, configLang));
          if (!eligible) continue;
        }
        push(q, pack);
      }
    }
  }

  // Last-resort fillers ensure the coding stage is never empty.
  for (const q of CODING_BANK) {
    if (out.length >= 6) break;
    if (q.fixedLanguage === 'sql' && configLang !== 'sql') continue;
    if (!seen.has(q.id)) push(q, getPack('dsa'));
  }
  return out;
}

function buildDesignPool(packs: TopicKnowledgePack[], interleavePacks = false): PlannedQuestion[] {
  const out: PlannedQuestion[] = [];
  const seen = new Set<string>();

  const push = (q: KnowledgeSystemDesignQuestion) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    out.push({
      id: q.id,
      section: 'system_design',
      type: 'system_design',
      stage: 'system_design',
      title: q.title,
      difficulty: q.difficulty,
      prompt: q.prompt,
      displayText: q.displayText,
      hints: q.hints,
      constraints: q.constraints,
      knowledgePoints: q.blueprint,
      followUpProbes: q.followUps,
    });
  };

  if (interleavePacks && packs.length > 1) {
    // Interleave system design questions across packs so database/schema design
    // appears naturally in full/multi-section interviews alongside general architecture.
    const orderedPacks = packs.some((p) => p.key === 'sql')
      ? [
          ...packs.filter((p) => p.key !== 'sql').slice(0, 1),
          ...packs.filter((p) => p.key === 'sql'),
          ...packs.filter((p) => p.key !== 'sql').slice(1),
        ]
      : packs;
    const queues = orderedPacks.map((pack) => ({
      items: pack.systemDesignQuestionIds
        .map((id) => getSystemDesignQuestionById(id))
        .filter((q): q is KnowledgeSystemDesignQuestion => Boolean(q)),
      cursor: 0,
    }));
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const entry of queues) {
        while (entry.cursor < entry.items.length) {
          const q = entry.items[entry.cursor++];
          if (!seen.has(q.id)) {
            push(q);
            progressed = true;
            break;
          }
        }
      }
    }
  } else {
    for (const pack of packs) {
      for (const id of pack.systemDesignQuestionIds) {
        const q = getSystemDesignQuestionById(id);
        if (q) push(q);
      }
    }
  }
  // Fill from the full design bank if the topic packs list fewer than needed.
  for (const q of SYSTEM_DESIGN_BANK) push(q);
  return out;
}

export function buildStagePool(stage: QuestionStage, config: PlanConfig): PlannedQuestion[] {
  const interleavePacks =
    config.mode === 'full' || (config.focusSections?.length ?? 0) > 1;
  switch (stage) {
    case 'introduction':
      return [buildIntroQuestion(config)];
    case 'technical': {
      const packs = resolveTopicPacks({
        topic: config.topic,
        mode: config.mode,
        focusSections: config.focusSections,
        programmingLanguage: config.programmingLanguage,
      });
      return buildTechnicalPool(packs, config.difficulty, interleavePacks);
    }
    case 'coding': {
      const packs = resolveTopicPacks({
        topic: config.topic,
        mode: config.mode,
        focusSections: config.focusSections,
        programmingLanguage: config.programmingLanguage,
      });
      return buildCodingPool(packs, config.programmingLanguage, interleavePacks);
    }
    case 'system_design': {
      const packs = resolveTopicPacks({
        topic: config.topic,
        mode: config.mode,
        focusSections: config.focusSections,
        programmingLanguage: config.programmingLanguage,
      });
      return buildDesignPool(packs, interleavePacks);
    }
    default:
      return [];
  }
}

// ── Plan building & normalization ────────────────────────────────────────────

function adjustCountsForMaxQuestions(counts: StageCounts, maxQuestions?: number): StageCounts {
  if (!maxQuestions || maxQuestions <= 0) return counts;
  const c = { ...counts };
  let total = c.introduction + c.technical + c.coding + c.system_design;
  // Shed extra coding/design questions first so a trimmed interview keeps its
  // conceptual technical depth. Never drop below 1 question per stage.
  while (total > maxQuestions) {
    if (c.coding > 1) {
      c.coding -= 1;
    } else if (c.system_design > 1) {
      c.system_design -= 1;
    } else if (c.technical > 1) {
      c.technical -= 1;
    } else {
      break;
    }
    total -= 1;
  }
  return c;
}

/**
 * Build a complete, strictly ordered plan:
 * introduction -> technical -> coding -> system_design.
 */
export function buildQuestionPlan(options: {
  topic: string;
  mode: string;
  difficulty: string;
  focusSections?: QuestionSection[];
  programmingLanguage?: string;
  durationMinutes?: number;
  maxQuestions?: number;
}): PlannedQuestion[] {
  const config: PlanConfig = {
    topic: options.topic,
    mode: options.mode,
    difficulty: options.difficulty,
    focusSections: options.focusSections,
    programmingLanguage: options.programmingLanguage,
    durationMinutes: options.durationMinutes,
  };

  const counts = adjustCountsForMaxQuestions(getStageCounts(options.durationMinutes), options.maxQuestions);
  const plan: PlannedQuestion[] = [];
  const usedIds = new Set<string>();

  for (const stage of QUESTION_STAGE_SEQUENCE) {
    const pool = buildStagePool(stage, config);
    let added = 0;
    for (const q of pool) {
      if (added >= counts[stage]) break;
      let id = q.id;
      if (usedIds.has(id)) id = `${id}-${stage}-${added + 1}`;
      usedIds.add(id);
      plan.push(id === q.id ? q : { ...q, id });
      added += 1;
    }
  }

  return plan;
}

/**
 * Repair any plan (legacy stored plans, AI-generated resume plans, or partially filled plans)
 * so that it follows the strict stage order and contains the required number of questions
 * for every stage. Deterministic knowledge-bank questions fill any gaps.
 */
export function ensureStagedPlan(plan: PlannedQuestion[], config: PlanConfig): PlannedQuestion[] {
  const counts = getStageCounts(config.durationMinutes);
  const buckets: Record<QuestionStage, PlannedQuestion[]> = {
    introduction: [],
    technical: [],
    coding: [],
    system_design: [],
  };
  const usedIds = new Set<string>();

  const uniqueId = (base: string, stage: QuestionStage): string => {
    let id = base || `${stage}-question`;
    let n = 1;
    while (usedIds.has(id)) {
      id = `${base}-${stage}-${n}`;
      n += 1;
    }
    return id;
  };

  for (const raw of plan ?? []) {
    if (!raw || typeof raw.prompt !== 'string' || !raw.prompt.trim()) continue;
    const stage = inferQuestionStage(raw);
    if (buckets[stage].length >= counts[stage]) continue;

    const title = raw.title?.trim() || raw.prompt.trim().slice(0, 64);
    let q: PlannedQuestion = {
      ...raw,
      id: raw.id || `${stage}-${buckets[stage].length + 1}`,
      title,
      section: raw.section || 'technical' as QuestionSection,
      type: raw.type || (stage === 'coding' ? 'coding' : stage === 'system_design' ? 'system_design' : 'conceptual'),
      displayText: raw.displayText?.trim() || raw.prompt.trim(),
      stage,
    };

    if (stage === 'coding') {
      const isSql = q.type === 'sql' || String(q.language || '').toLowerCase().trim() === 'sql';
      // The configured/selected language is authoritative so the editor,
      // starter template, question label and executed language always agree.
      const lang = isSql
        ? 'sql'
        : normalizeCodingLanguage(config.programmingLanguage || q.language || 'javascript');
      const originalLang = normalizeCodingLanguage(q.language);
      // Never show a full solution in the editor. If a stored/AI-generated starter
      // does not look like a TODO stub (or is in a different language), replace
      // it with a safe generated stub in the selected language.
      const rawStarter = typeof q.starterCode === 'string' ? q.starterCode.trim() : '';
      const looksLikeStub = Boolean(rawStarter) && /\bTODO\b|your (code|solution|implementation) here|implement (your|the)\b/i.test(rawStarter);
      const keepRawStarter = looksLikeStub && (isSql ? originalLang === 'sql' : originalLang === lang);
      q = {
        ...q,
        type: isSql ? 'sql' : 'coding',
        language: lang,
        section: isSql ? 'sql' : sectionForLanguage(lang),
        starterCode: keepRawStarter
          ? rawStarter
          : getStarterTemplateForLanguage(
              { ...q, type: isSql ? 'sql' : 'coding', language: lang, starterCode: undefined },
              lang
            ),
        displayText: formatCodingDisplayTextForLanguage(q.displayText || q.prompt, lang),
      };
    }

    q = { ...q, id: uniqueId(q.id, stage) };
    usedIds.add(q.id);
    buckets[stage].push(q);
  }

  for (const stage of QUESTION_STAGE_SEQUENCE) {
    if (buckets[stage].length >= counts[stage]) continue;
    const pool = buildStagePool(stage, config);
    for (const candidate of pool) {
      if (buckets[stage].length >= counts[stage]) break;
      if (usedIds.has(candidate.id)) continue;
      usedIds.add(candidate.id);
      buckets[stage].push(candidate);
    }
    // Absolute fallback: if every pool id collided, re-add with a fresh unique id.
    if (buckets[stage].length < counts[stage] && pool.length > 0) {
      let i = 0;
      while (buckets[stage].length < counts[stage] && i < pool.length) {
        const candidate = pool[i];
        const id = uniqueId(`${candidate.id}-alt`, stage);
        usedIds.add(id);
        buckets[stage].push({ ...candidate, id });
        i += 1;
      }
    }
  }

  return QUESTION_STAGE_SEQUENCE.flatMap((stage) => buckets[stage]);
}

/** Legacy helper: list the topic sections for a topic/mode. */
export function topicToSections(topic: string, mode: string): QuestionSection[] {
  const packs = resolveTopicPacks({ topic, mode });
  const sections: QuestionSection[] = [];
  for (const p of packs) {
    if (!sections.includes(p.section)) sections.push(p.section);
  }
  if (sections.length === 0) sections.push('dsa', 'system_design');
  return sections;
}

// ── Starter templates ────────────────────────────────────────────────────────

const SQL_TODO_STUB = `-- TODO: Replace this placeholder with your solution query.
-- Available tables:
--   employees(id, name, salary, department_id, manager_id, hire_date)
--   departments(id, name, location)
--   customers(id, name, email, country)
--   orders(id, customer_id, order_date, amount, status)
SELECT 1 AS todo;
`;

/** Ensure the visible problem text always shows the language actually selected. */
export function formatCodingDisplayTextForLanguage(
  displayText: string | undefined,
  lang: string
): string {
  const normalized = normalizeCodingLanguage(lang);
  const base = (displayText || '').trim();
  const languageLine = `Language: ${normalized}`;
  if (!base) return languageLine;
  if (/^Language:\s*.*$/im.test(base)) {
    return base.replace(/^Language:\s*.*$/im, languageLine);
  }
  return `${base}\n\n${languageLine}`;
}

export function getStarterTemplateForLanguage(question: PlannedQuestion, lang: string): string {
  const normalized = normalizeCodingLanguage(lang);

  if (question.type === 'sql' || normalized === 'sql') {
    const rawSqlStarter = question.starterCode?.trim() || '';
    return /\bTODO\b/i.test(rawSqlStarter) ? rawSqlStarter : SQL_TODO_STUB;
  }

  // Knowledge-bank coding questions can generate a language-appropriate TODO stub on demand.
  const kb = getCodingQuestionById(question.id);
  if (kb) return renderCodingStarter(kb, normalized);

  if (question.starterCode?.trim() && normalizeCodingLanguage(question.language) === normalized) {
    return question.starterCode;
  }

  const title = question.title || 'Coding Task';
  switch (normalized) {
    case 'python':
      return `# ${title}\n# TODO: implement your solution\ndef solve():\n    # TODO: write your solution here\n    pass\n\nif __name__ == "__main__":\n    print(solve())\n`;
    case 'cpp':
      return `// ${title}\n#include <iostream>\n#include <vector>\n#include <string>\n#include <unordered_map>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    // TODO: implement your solution and add sample tests\n    return 0;\n}\n`;
    case 'c':
      return `/* ${title} */\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main(void) {\n    /* TODO: implement your solution and add sample tests */\n    return 0;\n}\n`;
    case 'java':
      return `// ${title}\nimport java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        // TODO: implement your solution and add sample tests\n        System.out.println("TODO: implement");\n    }\n}\n`;
    case 'typescript':
      return `// ${title}\nfunction solve(): unknown {\n  // TODO: implement your solution\n  return null;\n}\n\nconsole.log(solve());\n`;
    case 'go':
      return `// ${title}\npackage main\n\nimport "fmt"\n\nfunc main() {\n\t// TODO: implement your solution and add sample tests\n\tfmt.Println("TODO: implement")\n}\n`;
    case 'rust':
      return `// ${title}\nfn main() {\n    // TODO: implement your solution and add sample tests\n    println!("TODO: implement");\n}\n`;
    case 'csharp':
      return `// ${title}\nusing System;\n\nclass Program {\n    static void Main() {\n        // TODO: implement your solution and add sample tests\n        Console.WriteLine("TODO: implement");\n    }\n}\n`;
    default:
      return `// ${title}\n// TODO: implement your solution\nfunction solve() {\n  // TODO: write your solution here\n}\n\nconsole.log(solve());\n`;
  }
}

export function getActiveQuestion(
  plan: PlannedQuestion[],
  index: number
): PlannedQuestion | null {
  if (!plan || !plan.length || index < 0 || index >= plan.length) return null;
  return plan[index];
}

// Re-export knowledge helpers commonly needed by UI/server callers.
export { TOPIC_PACKS, resolveTopicPacks };
