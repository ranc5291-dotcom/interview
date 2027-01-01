// Speech animation planning for ZenNat's live avatar.
//
// Pure, deterministic helpers that convert interviewer text (plus optional
// neural word timings) into a viseme timeline and purposeful gesture beats.
// Keeping this module free of browser APIs lets the interview tests exercise it.

export type VisemeId =
  | "rest"
  | "M"
  | "AA"
  | "EH"
  | "IH"
  | "OH"
  | "UW"
  | "FV"
  | "TH"
  | "S"
  | "D";

export interface MouthShape {
  viseme: VisemeId;
  openness: number;
  width: number;
  roundness: number;
}

export const VISEME_SHAPES: Record<VisemeId, MouthShape> = {
  rest: { viseme: "rest", openness: 0.02, width: 1.0, roundness: 0 },
  M: { viseme: "M", openness: 0.0, width: 1.03, roundness: 0 },
  AA: { viseme: "AA", openness: 1.0, width: 1.06, roundness: 0 },
  EH: { viseme: "EH", openness: 0.64, width: 1.1, roundness: 0 },
  IH: { viseme: "IH", openness: 0.36, width: 1.15, roundness: 0 },
  OH: { viseme: "OH", openness: 0.78, width: 0.84, roundness: 0.78 },
  UW: { viseme: "UW", openness: 0.36, width: 0.68, roundness: 1 },
  FV: { viseme: "FV", openness: 0.17, width: 1.02, roundness: 0 },
  TH: { viseme: "TH", openness: 0.29, width: 1.02, roundness: 0 },
  S: { viseme: "S", openness: 0.14, width: 1.12, roundness: 0 },
  D: { viseme: "D", openness: 0.22, width: 1.0, roundness: 0 },
};

export const VISEME_IDS: VisemeId[] = [
  "rest",
  "M",
  "AA",
  "EH",
  "IH",
  "OH",
  "UW",
  "FV",
  "TH",
  "S",
  "D",
];

export type SpeechIntent =
  | "greeting"
  | "question"
  | "explanation"
  | "emphasis"
  | "affirmation"
  | "closing"
  | "feedback";

export type AvatarPoseId = "greet" | "explain" | "ask" | "emphasis" | "settle";

export const AVATAR_POSE_LABELS: Record<AvatarPoseId, string> = {
  greet: "Greeting you warmly",
  explain: "Explaining with open hands",
  ask: "Asking a question",
  emphasis: "Emphasising the key point",
  settle: "Wrapping up calmly",
};

export interface SpeechWordTiming {
  text: string;
  offsetMs: number;
  durationMs: number;
}

export interface VisemeCue {
  startMs: number;
  endMs: number;
  viseme: VisemeId;
  openness: number;
  width: number;
  roundness: number;
  wordIndex: number;
  emphasis: number;
  text: string;
}

export interface SpeechPlan {
  text: string;
  intent: SpeechIntent;
  durationMs: number;
  words: SpeechWordTiming[];
  cues: VisemeCue[];
  variant: number;
}

export interface GestureBeat {
  startMs: number;
  endMs: number;
  pose: AvatarPoseId;
  label: string;
}

export interface GestureSample {
  pose: AvatarPoseId;
  label: string;
  beatIndex: number;
}

const EMPHASIS_WORDS = new Set([
  "important",
  "key",
  "critical",
  "essential",
  "remember",
  "never",
  "always",
  "must",
  "specifically",
  "especially",
  "because",
  "therefore",
  "however",
  "actually",
  "really",
  "main",
  "core",
  "first",
  "finally",
  "complexity",
  "tradeoff",
  "trade",
  "notice",
  "careful",
]);

const DIGRAPHS: { match: string; viseme: VisemeId; weight: number }[] = [
  { match: "tion", viseme: "S", weight: 0.9 },
  { match: "sion", viseme: "S", weight: 0.9 },
  { match: "ough", viseme: "OH", weight: 1.0 },
  { match: "th", viseme: "TH", weight: 0.7 },
  { match: "sh", viseme: "S", weight: 0.8 },
  { match: "ch", viseme: "S", weight: 0.8 },
  { match: "ph", viseme: "FV", weight: 0.7 },
  { match: "wh", viseme: "UW", weight: 0.9 },
  { match: "ck", viseme: "S", weight: 0.6 },
  { match: "ng", viseme: "S", weight: 0.5 },
  { match: "qu", viseme: "UW", weight: 0.8 },
  { match: "oo", viseme: "UW", weight: 1.5 },
  { match: "ee", viseme: "IH", weight: 1.5 },
  { match: "ea", viseme: "IH", weight: 1.4 },
  { match: "ai", viseme: "EH", weight: 1.4 },
  { match: "ay", viseme: "EH", weight: 1.4 },
  { match: "oa", viseme: "OH", weight: 1.4 },
  { match: "ou", viseme: "OH", weight: 1.4 },
  { match: "ow", viseme: "OH", weight: 1.4 },
  { match: "oi", viseme: "OH", weight: 1.2 },
  { match: "oy", viseme: "OH", weight: 1.2 },
  { match: "au", viseme: "OH", weight: 1.3 },
  { match: "aw", viseme: "OH", weight: 1.3 },
  { match: "ie", viseme: "IH", weight: 1.2 },
  { match: "ue", viseme: "UW", weight: 1.2 },
  { match: "ui", viseme: "UW", weight: 1.2 },
];

const SINGLE_VISEMES: Record<string, { viseme: VisemeId; weight: number }> = {
  a: { viseme: "AA", weight: 1.5 },
  e: { viseme: "EH", weight: 1.35 },
  i: { viseme: "IH", weight: 1.25 },
  o: { viseme: "OH", weight: 1.4 },
  u: { viseme: "UW", weight: 1.3 },
  y: { viseme: "IH", weight: 1.0 },
  b: { viseme: "M", weight: 0.55 },
  p: { viseme: "M", weight: 0.55 },
  m: { viseme: "M", weight: 0.55 },
  f: { viseme: "FV", weight: 0.7 },
  v: { viseme: "FV", weight: 0.7 },
  w: { viseme: "UW", weight: 0.8 },
  q: { viseme: "UW", weight: 0.8 },
  s: { viseme: "S", weight: 0.75 },
  z: { viseme: "S", weight: 0.75 },
  x: { viseme: "S", weight: 0.75 },
  j: { viseme: "S", weight: 0.75 },
  c: { viseme: "S", weight: 0.7 },
  t: { viseme: "D", weight: 0.55 },
  d: { viseme: "D", weight: 0.55 },
  n: { viseme: "D", weight: 0.55 },
  l: { viseme: "D", weight: 0.6 },
  k: { viseme: "D", weight: 0.55 },
  g: { viseme: "D", weight: 0.55 },
  h: { viseme: "D", weight: 0.45 },
  r: { viseme: "D", weight: 0.6 },
};

interface VisemeToken {
  viseme: VisemeId;
  weight: number;
}

function lettersOf(word: string): string {
  return word.toLowerCase().replace(/[^a-z]/g, "");
}

function dropSilentEndings(letters: string): string {
  if (letters.length <= 3) return letters;
  if (letters.endsWith("e") && !letters.endsWith("ee") && !letters.endsWith("le")) {
    return letters.slice(0, -1);
  }
  return letters;
}

/** Convert one English word into a compact sequence of viseme tokens. */
export function wordToVisemeTokens(rawWord: string): VisemeToken[] {
  const letters = dropSilentEndings(lettersOf(rawWord));
  const tokens: VisemeToken[] = [];
  let i = 0;
  while (i < letters.length) {
    const slice = letters.slice(i);
    let matched = false;
    for (const rule of DIGRAPHS) {
      if (slice.startsWith(rule.match)) {
        tokens.push({ viseme: rule.viseme, weight: rule.weight });
        i += rule.match.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    const single = SINGLE_VISEMES[letters[i]];
    if (single) tokens.push({ ...single });
    else tokens.push({ viseme: "D", weight: 0.5 });
    i += 1;
  }

  // Merge repeated shapes (e.g. "ll", "tt") so the mouth does not flicker.
  const merged: VisemeToken[] = [];
  for (const token of tokens) {
    const prev = merged[merged.length - 1];
    if (prev && prev.viseme === token.viseme) {
      prev.weight = Math.min(2.2, prev.weight + token.weight * 0.65);
    } else {
      merged.push({ ...token });
    }
  }
  if (!merged.length) merged.push({ viseme: "rest", weight: 0.6 });
  return merged;
}

function safeWordTimings(words: SpeechWordTiming[]): SpeechWordTiming[] {
  return words
    .filter((w) => w && typeof w.text === "string" && w.text.trim().length > 0)
    .map((w) => ({
      text: w.text.trim(),
      offsetMs: Math.max(0, Number.isFinite(w.offsetMs) ? w.offsetMs : 0),
      durationMs: Math.max(20, Number.isFinite(w.durationMs) ? w.durationMs : 180),
    }))
    .sort((a, b) => a.offsetMs - b.offsetMs);
}

/** Estimate natural word timings when the TTS engine provided none. */
export function estimateWordTimings(text: string, durationMs: number): SpeechWordTiming[] {
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  if (!rawWords.length) return [];
  const weights = rawWords.map((raw) => {
    const letters = lettersOf(raw);
    const vowels = (letters.match(/[aeiouy]/g) || []).length;
    const pauses = /[,;:]$/.test(raw) ? 1.8 : /[.!?]$/.test(raw) ? 2.6 : 0;
    return Math.max(1.2, letters.length * 0.55 + vowels * 1.8 + pauses);
  });
  const total = weights.reduce((sum, w) => sum + w, 0);
  const usable = Math.max(300, durationMs);
  let cursor = 0;
  return rawWords.map((text, index) => {
    const slice = (weights[index] / total) * usable;
    const pause = /[.!?]$/.test(text) ? Math.min(140, slice * 0.22) : 0;
    const spoken = Math.max(60, slice - pause);
    const entry: SpeechWordTiming = {
      text,
      offsetMs: cursor,
      durationMs: spoken,
    };
    cursor += slice;
    return entry;
  });
}

export function estimateSpeechDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(900, Math.min(45_000, words * 330 + 350));
}

export function classifySpeechIntent(text: string): SpeechIntent {
  const t = text.trim().toLowerCase();
  if (!t) return "explanation";

  if (
    /\b(thank you for (your time|joining|the conversation)|that wraps up|that concludes|we('| ha)ve reached the end|end of (the|our) interview|good luck|take care|this is my final|any questions for me)\b/.test(
      t
    )
  ) {
    return "closing";
  }
  if (
    /^(welcome|hello|hi\b|hey\b|good (morning|afternoon|evening)|great to meet you)\b/.test(t) ||
    /\b(i'?m zennat|my name is zennat)\b/.test(t)
  ) {
    // A pure "Hi, how are you?" style opener is still a question (below); a
    // self-introduction or greeting without a question mark is a greeting.
    if (!/\?/.test(t) || /\b(i'?m zennat|my name is zennat)\b/.test(t)) {
      return "greeting";
    }
  }
  const hasQuestionMark = /\?/.test(t);
  const startsQuestion =
    /^(what|how|why|when|where|which|who|whom|whose|can you|could you|would you|will you|do you|did you|have you|are you|is there|is it|tell me|walk me through|explain|describe|talk me through|give me|show me|let'?s)\b/.test(
      t
    );
  if (hasQuestionMark || startsQuestion) return "question";

  if (
    /^(great|exactly|correct|nice|well done|good answer|that'?s (right|correct)|that is (right|correct)|absolutely|perfect|got it|makes sense|i see|love that|wonderful|excellent)\b/.test(
      t
    )
  ) {
    return "affirmation";
  }
  if (
    /\b(important|key point|critical|essential|remember|never|always|must|specifically|especially|because|therefore|however|the main|trade-?off|complexity|big o|o of)\b/.test(
      t
    ) ||
    /!/.test(t)
  ) {
    return "emphasis";
  }
  if (
    /\b(let me explain|for example|for instance|in other words|this means|typically|usually|the reason|first,|second,|third,|finally,|on the other hand)\b/.test(
      t
    )
  ) {
    return "explanation";
  }
  return "explanation";
}

function emphasisForWord(
  word: SpeechWordTiming,
  index: number,
  total: number
): number {
  const plain = word.text.toLowerCase().replace(/[^a-z-]/g, "");
  let score = 0;
  if (EMPHASIS_WORDS.has(plain)) score = 0.85;
  const rawUpper = word.text.replace(/[^A-Za-z]/g, "");
  if (rawUpper.length >= 2 && rawUpper === rawUpper.toUpperCase()) score = Math.max(score, 0.95);
  if (/!/.test(word.text)) score = Math.max(score, 0.75);
  if (index === 0 && total > 4) score = Math.max(score, 0.35);
  return score;
}

export interface BuildSpeechPlanOptions {
  wordTimings?: SpeechWordTiming[] | null;
  durationMs?: number | null;
  variant?: number;
}

/** Build the timed mouth-shape timeline for one spoken chunk. */
export function buildSpeechPlan(text: string, options: BuildSpeechPlanOptions = {}): SpeechPlan {
  const clean = text.replace(/\s+/g, " ").trim();
  const provided = options.wordTimings ? safeWordTimings(options.wordTimings) : [];
  let words: SpeechWordTiming[];
  let durationMs: number;

  if (provided.length) {
    words = provided.map((w) => ({
      ...w,
      offsetMs: Math.round(w.offsetMs * 10) / 10,
      durationMs: Math.round(w.durationMs * 10) / 10,
    }));
    const lastEnd = Math.max(...words.map((w) => w.offsetMs + w.durationMs));
    durationMs = Math.max(
      200,
      options.durationMs && Number.isFinite(options.durationMs) && options.durationMs > lastEnd
        ? options.durationMs
        : lastEnd + 220
    );
  } else {
    durationMs = Math.max(
      300,
      options.durationMs && Number.isFinite(options.durationMs)
        ? options.durationMs
        : estimateSpeechDurationMs(clean)
    );
    words = estimateWordTimings(clean, durationMs);
  }

  const cues: VisemeCue[] = [];
  words.forEach((word, wordIndex) => {
    const tokens = wordToVisemeTokens(word.text);
    const totalWeight = tokens.reduce((sum, t) => sum + t.weight, 0) || 1;
    const emphasis = emphasisForWord(word, wordIndex, words.length);
    let cursor = word.offsetMs;
    const wordEnd = word.offsetMs + word.durationMs;
    tokens.forEach((token, tokenIndex) => {
      const share =
        tokenIndex === tokens.length - 1
          ? Math.max(8, wordEnd - cursor)
          : Math.max(8, (token.weight / totalWeight) * word.durationMs);
      const endMs = Math.min(wordEnd, cursor + share);
      const shape = VISEME_SHAPES[token.viseme];
      cues.push({
        startMs: cursor,
        endMs: Math.max(cursor + 8, endMs),
        viseme: shape.viseme,
        openness: shape.openness,
        width: shape.width,
        roundness: shape.roundness,
        wordIndex,
        emphasis,
        text: word.text,
      });
      cursor = endMs;
    });
  });

  cues.sort((a, b) => a.startMs - b.startMs);
  const lastCueEnd = cues.length ? cues[cues.length - 1].endMs : 0;
  durationMs = Math.max(durationMs, lastCueEnd + 80);

  return {
    text: clean,
    intent: classifySpeechIntent(clean),
    durationMs,
    words,
    cues,
    variant: Math.max(0, Math.floor(options.variant ?? 0)),
  };
}

/** Purposeful gesture beats for a spoken chunk, chosen by intent + variant. */
export function buildGestureBeats(
  intent: SpeechIntent,
  variant: number,
  durationMs: number
): GestureBeat[] {
  const d = Math.max(500, durationMs);
  const beat = (start: number, end: number, pose: AvatarPoseId): GestureBeat => ({
    startMs: d * start,
    endMs: d * end,
    pose,
    label: AVATAR_POSE_LABELS[pose],
  });
  const alt = Math.abs(Math.floor(variant)) % 2;

  switch (intent) {
    case "greeting":
      return d > 2200
        ? [beat(0, 0.62, "greet"), beat(0.62, 1, "explain")]
        : [beat(0, 1, "greet")];
    case "question":
      if (d > 5000) {
        return alt
          ? [beat(0, 0.34, "ask"), beat(0.34, 0.72, "explain"), beat(0.72, 1, "ask")]
          : [beat(0, 0.68, "ask"), beat(0.68, 1, "explain")];
      }
      return [beat(0, 1, "ask")];
    case "affirmation":
      return d > 3000
        ? [beat(0, 0.55, "greet"), beat(0.55, 1, "settle")]
        : [beat(0, 1, "greet")];
    case "emphasis":
      return d > 2400
        ? [beat(0, 0.62, "emphasis"), beat(0.62, 1, "explain")]
        : [beat(0, 1, "emphasis")];
    case "closing":
      return d > 3600
        ? [beat(0, 0.55, "settle"), beat(0.55, 1, "greet")]
        : [beat(0, 1, "settle")];
    case "feedback":
      return d > 3000
        ? [beat(0, 0.52, "explain"), beat(0.52, 1, "emphasis")]
        : [beat(0, 1, "explain")];
    case "explanation":
    default:
      if (d > 5200) {
        return alt
          ? [beat(0, 0.32, "emphasis"), beat(0.32, 0.74, "explain"), beat(0.74, 1, "settle")]
          : [beat(0, 0.36, "explain"), beat(0.36, 0.74, "emphasis"), beat(0.74, 1, "settle")];
      }
      if (d > 2600) {
        return alt
          ? [beat(0, 0.42, "emphasis"), beat(0.42, 1, "explain")]
          : [beat(0, 0.68, "explain"), beat(0.68, 1, "emphasis")];
      }
      return [beat(0, 1, alt ? "emphasis" : "explain")];
  }
}

export function sampleGestureBeats(
  beats: GestureBeat[],
  timeMs: number
): GestureSample {
  if (!beats.length) {
    return { pose: "settle", label: AVATAR_POSE_LABELS.settle, beatIndex: 0 };
  }
  const t = Math.max(0, timeMs);
  for (let i = 0; i < beats.length; i += 1) {
    const b = beats[i];
    if (t >= b.startMs && t < b.endMs) {
      return { pose: b.pose, label: b.label, beatIndex: i };
    }
  }
  const lastIndex = beats.length - 1;
  const last = beats[lastIndex];
  return { pose: last.pose, label: last.label, beatIndex: lastIndex };
}
