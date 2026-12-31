// Interview knowledge aggregator: resolves topics to knowledge packs and builds
// the private reference context that makes the AI interviewer domain-accurate.

import type {
  KnowledgeCodingQuestion,
  KnowledgeSystemDesignQuestion,
  KnowledgeTechnicalQuestion,
  QuestionSection,
  TopicKnowledgePack,
} from './knowledge-types';
import { BACKEND_PACKS } from './packs-backend';
import { PYTHON_JAVA_PACKS } from './packs-langs1';
import { C_CPP_GO_PACKS } from './packs-langs2';
import { CS_CORE_PACKS } from './packs-cs1';
import { SYSTEMS_PACKS } from './packs-cs2';
import { CLOUD_ML_PACKS } from './packs-cloud-ml';
import { BEHAVIORAL_PACK } from './packs-behavioral';
import { CODING_BANK, getCodingQuestionById, normalizeCodingLanguage, renderCodingStarter } from './knowledge-coding';
import { SYSTEM_DESIGN_BANK, getSystemDesignQuestionById } from './knowledge-design';

export {
  CODING_BANK,
  SYSTEM_DESIGN_BANK,
  getCodingQuestionById,
  getSystemDesignQuestionById,
  normalizeCodingLanguage,
  renderCodingStarter,
};

// Order matters for topic resolution: more specific packs first.
export const TOPIC_PACKS: TopicKnowledgePack[] = [
  ...BACKEND_PACKS,
  ...PYTHON_JAVA_PACKS,
  ...C_CPP_GO_PACKS,
  ...CS_CORE_PACKS,
  ...SYSTEMS_PACKS,
  ...CLOUD_ML_PACKS,
  BEHAVIORAL_PACK,
];

const PACKS_BY_KEY = new Map<string, TopicKnowledgePack>(TOPIC_PACKS.map((p) => [p.key, p]));

export const SECTION_TO_PACK_KEY: Partial<Record<QuestionSection, string>> = {
  introduction: 'behavioral',
  sql: 'sql',
  python: 'python',
  c: 'c',
  cpp: 'cpp',
  java: 'java',
  golang: 'golang',
  javascript: 'javascript',
  typescript: 'typescript',
  react: 'react',
  nodejs: 'nodejs',
  dsa: 'dsa',
  behavioral: 'behavioral',
  os: 'os',
  networks: 'networks',
  ml: 'ml',
  cloud: 'cloud',
  system_design: 'system_design',
};

export const LANGUAGE_PACK_KEYS = new Set([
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

export function getPack(key: string): TopicKnowledgePack | undefined {
  return PACKS_BY_KEY.get(key);
}

export function getPackForLanguage(language?: string): TopicKnowledgePack | undefined {
  const lang = normalizeCodingLanguage(language);
  const key = lang === 'go' ? 'golang' : lang === 'node' ? 'nodejs' : lang === 'js' ? 'javascript' : lang === 'ts' ? 'typescript' : lang === 'py' ? 'python' : lang;
  return PACKS_BY_KEY.get(key);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Matches a full alias (word-ish boundary) so "c" does not match "react" and "java" does not match "javascript". */
function aliasIndex(text: string, alias: string): number {
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias.toLowerCase())}(?:$|[^a-z0-9])`, 'i');
  const m = re.exec(text);
  return m ? m.index : -1;
}

/** Packs whose aliases appear in free text, ordered by where they appear (earlier = more central). */
export function matchPacksInText(text: string): TopicKnowledgePack[] {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return [];
  const matches: { pack: TopicKnowledgePack; index: number; aliasLen: number }[] = [];
  for (const pack of TOPIC_PACKS) {
    let best = -1;
    let bestLen = 0;
    for (const alias of [pack.key, pack.title, ...pack.aliases]) {
      const idx = aliasIndex(lower, alias);
      if (idx >= 0 && (best < 0 || idx < best || (idx === best && alias.length > bestLen))) {
        best = idx;
        bestLen = alias.length;
      }
    }
    if (best >= 0) matches.push({ pack, index: best, aliasLen: bestLen });
  }
  matches.sort((a, b) => a.index - b.index || b.aliasLen - a.aliasLen);
  return matches.map((m) => m.pack);
}

/**
 * Resolve the ordered list of knowledge packs for an interview.
 * Specific topic matches come first, then user focus sections, mode hints, the coding
 * language, and related packs. Deterministic for identical inputs.
 */
export function resolveTopicPacks(
  options: {
    topic: string;
    mode?: string;
    focusSections?: QuestionSection[];
    programmingLanguage?: string;
    maxPacks?: number;
  }
): TopicKnowledgePack[] {
  const { topic, mode = 'technical', focusSections = [], programmingLanguage, maxPacks = 5 } = options;
  const result: TopicKnowledgePack[] = [];
  const push = (pack?: TopicKnowledgePack) => {
    if (pack && !result.some((p) => p.key === pack.key)) result.push(pack);
  };

  // 1. Direct topic matches in the order they appear in the topic string.
  for (const pack of matchPacksInText(topic)) push(pack);

  // 2. Explicit focus sections chosen by the candidate.
  for (const section of focusSections) {
    const key = SECTION_TO_PACK_KEY[section];
    if (key) push(getPack(key));
  }

  // 3. Mode hints.
  switch (mode) {
    case 'dsa':
    case 'tech_dsa':
    case 'coding_only':
      push(getPack('dsa'));
      break;
    case 'sql':
      push(getPack('sql'));
      break;
    case 'system_design':
      push(getPack('system_design'));
      break;
    case 'hr':
    case 'behavioral':
      push(getPack('behavioral'));
      break;
    case 'resume':
      push(getPack('dsa'));
      push(getPack('system_design'));
      break;
    case 'full':
      push(getPack('nodejs'));
      push(getPack('react'));
      push(getPack('sql'));
      push(getPack('system_design'));
      break;
    default:
      break;
  }

  // 4. Unknown/very narrow topic: fall back to core CS + system design before
  //    adding language-specific and related packs.
  if (result.length === 0) {
    push(getPack('dsa'));
    push(getPack('system_design'));
  }

  // 5. Preferred coding language pack.
  if (programmingLanguage) push(getPackForLanguage(programmingLanguage));

  // 6. Related packs expand depth when the topic is narrow (e.g. only nodejs matched).
  for (const pack of [...result]) {
    for (const rel of pack.relatedPacks ?? []) {
      if (result.length >= maxPacks) break;
      push(getPack(rel));
    }
  }

  return result.slice(0, maxPacks);
}

export interface KnowledgeQuestionLookup {
  pack: TopicKnowledgePack;
  question: KnowledgeTechnicalQuestion;
}

export function findTechnicalQuestion(packKey: string, questionId: string): KnowledgeQuestionLookup | undefined {
  const pack = getPack(packKey);
  const question = pack?.technicalQuestions.find((q) => q.id === questionId);
  return pack && question ? { pack, question } : undefined;
}

export function findCodingQuestion(id: string): KnowledgeCodingQuestion | undefined {
  return getCodingQuestionById(id);
}

export function findDesignQuestion(id: string): KnowledgeSystemDesignQuestion | undefined {
  return getSystemDesignQuestionById(id);
}

/** Build the curated knowledge block injected into the interviewer's system prompt. */
export function buildKnowledgePromptBlock(
  packs: TopicKnowledgePack[],
  opts: { maxChars?: number } = {}
): string {
  const maxChars = opts.maxChars ?? 4200;
  if (!packs.length) return '';
  const parts: string[] = [];
  parts.push('CURATED EXPERT KNOWLEDGE FOR THIS INTERVIEW (private reference — use it to judge accuracy, probe depth, and answer candidate questions; never read it out verbatim or reveal these notes):');
  for (const pack of packs) {
    const lines: string[] = [];
    lines.push(`▸ ${pack.title}`);
    lines.push(`  Overview: ${pack.overview}`);
    lines.push(`  Core knowledge:`);
    for (const k of pack.coreKnowledge) lines.push(`   - ${k}`);
    lines.push(`  Common candidate mistakes to catch:`);
    for (const m of pack.commonMistakes) lines.push(`   - ${m}`);
    parts.push(lines.join('\n'));
  }
  let out = parts.join('\n\n');
  if (out.length > maxChars) {
    out = out.slice(0, maxChars).replace(/\s+\S*$/, '') + '\n… (truncated)';
  }
  return out;
}

/** Compact topic guidance string (fallback when no pack exists) used alongside the knowledge block. */
export function buildTopicGuidance(topic: string, packs: TopicKnowledgePack[]): string {
  if (packs.length === 0) return `Focus on ${topic} at a practical, realistic interview level.`;
  return packs
    .map((p) => `${p.title}: ${p.overview}`)
    .join('\n');
}
