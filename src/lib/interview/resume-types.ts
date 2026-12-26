export interface StructuredResumeExperience {
  company: string;
  role: string;
  duration?: string;
  highlights: string[];
}

export interface StructuredResumeProject {
  name: string;
  techStack?: string[];
  highlights: string[];
}

export interface StructuredResumeEducation {
  institution: string;
  degree: string;
  year?: string;
  score?: string;
}

export interface StructuredResume {
  name?: string;
  email?: string;
  phone?: string;
  location?: string;
  summary?: string;
  skills: string[];
  experience: StructuredResumeExperience[];
  projects: StructuredResumeProject[];
  education: StructuredResumeEducation[];
  certifications: string[];
  achievements: string[];
}

const LANGUAGE_PATTERNS: { lang: string; pattern: RegExp; weight?: number }[] = [
  { lang: 'python', pattern: /\b(python|fastapi|django|flask|pytorch|tensorflow|pandas|numpy|scikit-?learn|langchain|sqlalchemy)\b/gi, weight: 2 },
  { lang: 'cpp', pattern: /\b(c\+\+|cpp|stl)\b/gi, weight: 2 },
  { lang: 'csharp', pattern: /\b(c#|csharp|\.net|asp\.net|unity)\b/gi, weight: 2 },
  { lang: 'java', pattern: /\b(java|spring\s*boot|spring|hibernate|maven|gradle)\b/gi, weight: 2 },
  { lang: 'typescript', pattern: /\b(typescript|nestjs|angular)\b/gi, weight: 2 },
  { lang: 'javascript', pattern: /\b(javascript|node\.?js|express\.?js|react\.?js|react|next\.?js|vue\.?js)\b/gi, weight: 1.5 },
  { lang: 'go', pattern: /\b(golang|\bgo\s+language|\bgin\b|\bgorm\b)\b/gi, weight: 2 },
  { lang: 'rust', pattern: /\b(rust|cargo|tokio|actix)\b/gi, weight: 2 },
  { lang: 'c', pattern: /\b(c\s+programming|ansi\s+c|embedded\s+c|\bgcc\b|malloc)\b/gi, weight: 2 },
  { lang: 'sql', pattern: /\b(sql|postgresql|postgres|mysql|sqlite|oracle|pl\/sql|sql\s+server)\b/gi, weight: 1 },
];

export function detectLanguagesFromResume(
  structured?: StructuredResume | null,
  rawText?: string
): string[] {
  const scores = new Map<string, number>();

  const addMatches = (text: string, multiplier: number) => {
    if (!text) return;
    for (const { lang, pattern, weight = 1 } of LANGUAGE_PATTERNS) {
      const matches = text.match(pattern);
      if (matches && matches.length > 0) {
        scores.set(lang, (scores.get(lang) ?? 0) + matches.length * weight * multiplier);
      }
    }
    if (/(?:^|[,;\s/|(])C(?:[,;\s/|) ]|$)/.test(text)) {
      scores.set('c', (scores.get('c') ?? 0) + 1.5 * multiplier);
    }
    if (/(?:^|[,;\s/|(])Go(?:[,;\s/|) ]|$)/.test(text)) {
      scores.set('go', (scores.get('go') ?? 0) + 1.5 * multiplier);
    }
  };

  if (structured) {
    addMatches(structured.skills.join(', '), 3);
    for (const p of structured.projects) {
      addMatches((p.techStack ?? []).join(', '), 2.5);
      addMatches(p.highlights.join(' '), 1.2);
    }
    for (const e of structured.experience) {
      addMatches(e.highlights.join(' '), 1.2);
    }
  }
  if (rawText) {
    addMatches(rawText, 0.6);
  }

  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);
}

export function detectPrimaryLanguageFromResume(
  structured?: StructuredResume | null,
  rawText?: string
): string {
  const langs = detectLanguagesFromResume(structured, rawText);
  const primary = langs.find((l) => l !== 'sql') || langs[0];
  return primary || 'python';
}
