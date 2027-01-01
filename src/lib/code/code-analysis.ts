/**
 * Lightweight static helpers for candidate-submitted code.
 * Used by the interview engine to tell a real implementation attempt apart
 * from an untouched TODO starter template.
 */

function stripCommentsAndNoise(line: string): string {
  return line
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/, '')
    .replace(/^\s*--.*$/, '')
    .replace(/^\s*#.*$/, '')
    .trim();
}

const SKELETON_PATTERNS: RegExp[] = [
  /^$/,
  /\bTODO\b/i,
  /^(pass|\.\.\.)$/,
  /^return(\s+(0|null|none|undefined|nil))?;?$/i,
  /^(console\.log\(\s*solve\(\)\s*\);?|print\(\s*solve\(\)\s*\))$/,
  /^if\s+__name__\s*==\s*["']__main__["']\s*:\s*$/,
  /^SELECT\s+1\s+AS\s+todo\s*;?$/i,
  /^(export\s+)?(default\s+)?(async\s+)?function\s+[A-Za-z_$][\w$]*\s*\([^)]*\)\s*(?::\s*[^{]+)?\{$/,
  /^(def|class)\s+[A-Za-z_]\w*.*:\s*$/,
  /^(public\s+|private\s+|protected\s+|static\s+|final\s+|abstract\s+)*(class|interface|enum|record|struct)\s+[A-Za-z_]\w*.*\{?$/,
  /^(public\s+|private\s+|protected\s+|static\s+|final\s+|abstract\s+|synchronized\s+)*(void|int|long|double|float|boolean|char|String|[\w<>[\],.]+)\s+\w*\s*\([^)}]*\)\s*(throws\s+[\w.,\s]+)?\{?$/,
  /^(int|void)\s+main\s*\([^)]*\)\s*\{?$/,
  /^static\s+void\s+Main\s*\([^)]*\)\s*\{?$/,
  /^func\s+main\s*\(\s*\)\s*\{?$/,
  /^fn\s+main\s*\(\s*\)\s*\{?$/,
  /^(package|import|using|#include|#define|#pragma)\b.*$/,
  /^[{}();,]+$/,
  /^if\s+__name__\s*==\s*["']__main__["']\s*:\s*$/,
];

/**
 * Returns true when the candidate's editor content contains an actual
 * implementation attempt rather than only the TODO starter skeleton.
 */
export function hasSubstantiveCode(code: string | null | undefined): boolean {
  if (typeof code !== 'string' || !code.trim()) return false;
  const lines = code.split(/\r?\n/);
  for (const rawLine of lines) {
    const cleaned = stripCommentsAndNoise(rawLine);
    if (!cleaned) continue;
    if (SKELETON_PATTERNS.some((pattern) => pattern.test(cleaned))) continue;
    return true;
  }
  return false;
}
