import path from 'node:path';
import { pathToFileURL } from 'node:url';
import PDFParser from 'pdf2json';
import mammoth from 'mammoth';
import type { AIProvider } from '../ai/provider';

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

export interface ExtractionQuality {
  score: number;
  isUsable: boolean;
  reason: string;
}

export interface ResumeExtractionResult {
  text: string;
  method: 'pdfjs' | 'pdf2json' | 'ocr' | 'docx' | 'text';
  quality: ExtractionQuality;
  pageCount: number;
}

const MAX_OCR_PAGES = 4;

export function cleanResumeText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function assessExtractionQuality(text: string): ExtractionQuality {
  const trimmed = cleanResumeText(text);
  if (trimmed.length < 40) {
    return { score: 0, isUsable: false, reason: 'Too little text extracted' };
  }

  const totalChars = trimmed.length;
  const replacementChars = (trimmed.match(/[\uFFFD\u0001-\u0008\u000E-\u001F]/g) || []).length;
  const weirdRatio = replacementChars / totalChars;

  const alphaNum = (trimmed.match(/[a-zA-Z0-9]/g) || []).length;
  const alphaNumRatio = alphaNum / totalChars;

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const singleCharTokens = tokens.filter((t) => t.length === 1 && /[a-zA-Z]/.test(t)).length;
  const singleCharRatio = tokens.length > 0 ? singleCharTokens / tokens.length : 1;

  // Check for private-use Unicode glyphs commonly emitted by Type3 fonts without ToUnicode
  const puaChars = (trimmed.match(/[\uE000-\uF8FF]/g) || []).length;
  const puaRatio = puaChars / totalChars;

  const resumeKeywords =
    /\b(experience|education|skills|projects|project|summary|objective|university|college|school|b\.?tech|b\.?e|m\.?tech|bachelor|master|degree|cgpa|gpa|engineer|developer|intern|internship|python|java|javascript|typescript|react|node|sql|html|css|git|github|linkedin|email|phone|certifications?|achievements?|languages?|frameworks?|tools?)\b/gi;
  const keywordMatches = (trimmed.match(resumeKeywords) || []).length;

  let score = 1.0;
  const reasons: string[] = [];

  if (weirdRatio > 0.01) {
    score -= Math.min(0.6, weirdRatio * 10);
    reasons.push('corrupted character encoding');
  }
  if (puaRatio > 0.01) {
    score -= Math.min(0.7, puaRatio * 15);
    reasons.push('unmapped custom font glyphs');
  }
  if (alphaNumRatio < 0.5) {
    score -= 0.4;
    reasons.push('low readable text ratio');
  }
  if (singleCharRatio > 0.25) {
    score -= Math.min(0.5, singleCharRatio);
    reasons.push('fragmented single-character tokens');
  }
  if (trimmed.length >= 120 && keywordMatches < 2) {
    score -= 0.45;
    reasons.push('missing recognizable resume terms');
  }

  score = Math.max(0, Math.min(1, Number(score.toFixed(2))));

  const isUsable = score >= 0.55 && (keywordMatches >= 2 || trimmed.length < 120);
  return {
    score,
    isUsable,
    reason: reasons.length > 0 ? reasons.join(', ') : 'clean readable text',
  };
}

interface PositionedSpan {
  x: number;
  y: number;
  w: number;
  text: string;
}

function reconstructLinesFromSpans(spans: PositionedSpan[]): string {
  if (!spans.length) return '';

  // Sort top-to-bottom (PDF.js uses bottom-up Y, callers normalize to top-down), then left-to-right
  const sorted = [...spans].sort((a, b) => (Math.abs(a.y - b.y) < 3.5 ? a.x - b.x : a.y - b.y));

  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;
  let lastRightX = 0;

  for (const span of sorted) {
    const t = span.text;
    if (!t) continue;

    if (lastY === null || Math.abs(span.y - lastY) >= 3.5) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = t;
      lastY = span.y;
      lastRightX = span.x + span.w;
    } else {
      const gap = span.x - lastRightX;
      const needsSpace =
        gap > 1.8 && !currentLine.endsWith(' ') && !t.startsWith(' ');
      currentLine += (needsSpace ? ' ' : '') + t;
      lastRightX = Math.max(lastRightX, span.x + span.w);
    }
  }

  if (currentLine.trim()) lines.push(currentLine.trim());
  return lines.join('\n');
}

function getStandardFontDataUrl(): string {
  try {
    const fontsDir = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts');
    return pathToFileURL(fontsDir + path.sep).href;
  } catch {
    return '';
  }
}

async function loadPdfJsDocument(buffer: Buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const standardFontDataUrl = getStandardFontDataUrl();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
    verbosity: 0,
    ...(standardFontDataUrl ? { standardFontDataUrl } : {}),
  });

  return loadingTask.promise;
}

async function extractTextWithPdfJs(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  const doc = await loadPdfJsDocument(buffer);
  const pageTexts: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const content = await page.getTextContent();

      const spans: PositionedSpan[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str) continue;
        const tx = item.transform;
        const x = tx ? tx[4] : 0;
        const yBottom = tx ? tx[5] : 0;
        const yTop = viewport.height - yBottom;
        spans.push({
          x,
          y: yTop,
          w: typeof item.width === 'number' ? item.width : 0,
          text: item.str,
        });
      }

      const pageStr = reconstructLinesFromSpans(spans);
      if (pageStr.trim()) pageTexts.push(pageStr);
    }

    return {
      text: cleanResumeText(pageTexts.join('\n\n')),
      pageCount: doc.numPages,
    };
  } finally {
    await doc.destroy().catch(() => {});
  }
}

function safeDecodePdfText(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

function extractTextWithPdf2Json(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser(null, true);

    parser.on('pdfParser_dataError', (errData: Error | { parserError?: Error }) => {
      const err =
        errData instanceof Error
          ? errData
          : errData?.parserError instanceof Error
            ? errData.parserError
            : new Error('pdf2json parsing failed');
      reject(err);
    });

    parser.on('pdfParser_dataReady', (pdfData: { Pages?: { Texts?: { x?: number; y?: number; w?: number; R?: { T?: string }[] }[] }[] }) => {
      try {
        const pages = pdfData?.Pages ?? [];
        const pageStrings: string[] = [];

        for (const page of pages) {
          const spans: PositionedSpan[] = (page.Texts ?? [])
            .map((item) => ({
              x: (item.x ?? 0) * 16,
              y: (item.y ?? 0) * 16,
              w: (item.w ?? 0) * 16,
              text: (item.R ?? []).map((r) => safeDecodePdfText(r.T ?? '')).join(''),
            }))
            .filter((s) => s.text.length > 0);

          const lines = reconstructLinesFromSpans(spans);
          if (lines.trim()) pageStrings.push(lines);
        }

        const structured = cleanResumeText(pageStrings.join('\n\n'));
        if (structured.length >= 20) {
          resolve({ text: structured, pageCount: pages.length });
          return;
        }

        const raw = parser.getRawTextContent?.() || '';
        resolve({
          text: cleanResumeText(raw.replace(/-{5,}Page \(\d+\) Break-{5,}/g, '\n')),
          pageCount: pages.length,
        });
      } catch (e) {
        reject(e);
      }
    });

    parser.parseBuffer(buffer);
  });
}

class NodeCanvasFactory {
  private createCanvasFn: (width: number, height: number) => unknown;

  constructor(createCanvasFn: (width: number, height: number) => unknown) {
    this.createCanvasFn = createCanvasFn;
  }

  create(width: number, height: number) {
    const canvas = this.createCanvasFn(Math.max(1, width), Math.max(1, height)) as {
      width: number;
      height: number;
      getContext: (type: '2d') => unknown;
    };
    return {
      canvas,
      context: canvas.getContext('2d'),
    };
  }

  reset(canvasAndContext: { canvas: { width: number; height: number } }, width: number, height: number) {
    canvasAndContext.canvas.width = Math.max(1, width);
    canvasAndContext.canvas.height = Math.max(1, height);
  }

  destroy(canvasAndContext: { canvas: { width: number; height: number } | null; context: unknown }) {
    if (canvasAndContext.canvas) {
      canvasAndContext.canvas.width = 0;
      canvasAndContext.canvas.height = 0;
    }
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }
}

async function extractTextWithOcr(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  const [{ createCanvas }, { createWorker }] = await Promise.all([
    import('@napi-rs/canvas'),
    import('tesseract.js'),
  ]);

  const doc = await loadPdfJsDocument(buffer);
  const pagesToProcess = Math.min(doc.numPages, MAX_OCR_PAGES);
  const canvasFactory = new NodeCanvasFactory(createCanvas);
  const worker = await createWorker('eng');
  const pageTexts: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pagesToProcess; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 });
      const { canvas, context } = canvasFactory.create(
        Math.ceil(viewport.width),
        Math.ceil(viewport.height)
      ) as unknown as {
        canvas: { width: number; height: number; toBuffer: (mime: string) => Buffer };
        context: CanvasRenderingContext2D;
      };

      // Paint white background so transparent PDFs OCR sharply
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: context as unknown as CanvasRenderingContext2D,
        viewport,
        canvasFactory,
      } as never).promise;

      const pngBuffer = canvas.toBuffer('image/png');
      const result = await worker.recognize(pngBuffer);
      const text = cleanResumeText(result?.data?.text || '');
      if (text) pageTexts.push(text);

      canvasFactory.destroy({ canvas, context });
    }

    return {
      text: cleanResumeText(pageTexts.join('\n\n')),
      pageCount: doc.numPages,
    };
  } finally {
    await worker.terminate().catch(() => {});
    await doc.destroy().catch(() => {});
  }
}

export async function extractResumeTextFromFile(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<ResumeExtractionResult> {
  const name = fileName.toLowerCase();

  if (name.endsWith('.txt') || name.endsWith('.md') || mimeType.startsWith('text/')) {
    const text = cleanResumeText(buffer.toString('utf-8'));
    return {
      text,
      method: 'text',
      quality: assessExtractionQuality(text),
      pageCount: 1,
    };
  }

  if (
    name.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const res = await mammoth.extractRawText({ buffer });
    const text = cleanResumeText(res.value || '');
    return {
      text,
      method: 'docx',
      quality: assessExtractionQuality(text),
      pageCount: 1,
    };
  }

  if (name.endsWith('.pdf') || mimeType === 'application/pdf') {
    let best: ResumeExtractionResult | null = null;

    // 1. Primary: Mozilla PDF.js v4 (handles ToUnicode, CID, Type3 w/ CMap, Word, LaTeX, Google Docs)
    try {
      const pdfJsRes = await extractTextWithPdfJs(buffer);
      const quality = assessExtractionQuality(pdfJsRes.text);
      best = {
        text: pdfJsRes.text,
        method: 'pdfjs',
        quality,
        pageCount: pdfJsRes.pageCount,
      };
      if (quality.isUsable && quality.score >= 0.78) {
        return best;
      }
      console.warn(`[ResumeParser] pdfjs quality low (${quality.score}: ${quality.reason}), trying fallbacks`);
    } catch (err) {
      console.warn('[ResumeParser] pdfjs failed, trying pdf2json:', err);
    }

    // 2. Secondary: pdf2json
    try {
      const p2jRes = await extractTextWithPdf2Json(buffer);
      const quality = assessExtractionQuality(p2jRes.text);
      if (!best || quality.score > best.quality.score) {
        best = {
          text: p2jRes.text,
          method: 'pdf2json',
          quality,
          pageCount: p2jRes.pageCount,
        };
      }
      if (quality.isUsable && quality.score >= 0.8) {
        return best;
      }
    } catch (err) {
      console.warn('[ResumeParser] pdf2json failed:', err);
    }

    // 3. Tertiary (handles Canva/Figma Type3 custom glyphs without ToUnicode & scanned PDFs): OCR via Tesseract
    if (!best || !best.quality.isUsable) {
      console.log('[ResumeParser] Running Tesseract OCR fallback for PDF...');
      try {
        const ocrRes = await extractTextWithOcr(buffer);
        const quality = assessExtractionQuality(ocrRes.text);
        if (!best || quality.score >= best.quality.score || ocrRes.text.length > best.text.length * 1.3) {
          best = {
            text: ocrRes.text,
            method: 'ocr',
            quality,
            pageCount: ocrRes.pageCount,
          };
        }
      } catch (err) {
        console.error('[ResumeParser] OCR fallback failed:', err);
      }
    }

    if (best) return best;
    throw new Error('Could not extract text from PDF with any parser.');
  }

  throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT file.');
}

function safeParseJson<T>(content: string): T | null {
  try {
    return JSON.parse(content) as T;
  } catch {
    const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try { return JSON.parse(match[1]) as T; } catch { /* ignore */ }
    }
    const obj = content.match(/\{[\s\S]*\}/);
    if (obj) {
      try { return JSON.parse(obj[0]) as T; } catch { /* ignore */ }
    }
    return null;
  }
}

export async function structureResumeWithAI(
  provider: AIProvider,
  rawText: string
): Promise<StructuredResume | null> {
  const prompt = `Extract a STRICTLY ACCURATE structured JSON profile from the resume text below.
RULES:
- Extract ONLY facts explicitly present in the resume text.
- Preserve exact candidate name, companies, roles, project names, tech stacks, dates, degrees, GPAs/percentages, and metrics verbatim.
- If a resume section is not present, return an empty string/array — NEVER invent or hallucinate data.
- Fix minor OCR spacing/line-break glitches while keeping spelling and facts accurate.

RESUME TEXT:
"""
${rawText.slice(0, 8000)}
"""

Respond ONLY with valid JSON matching this schema:
{
  "name": "<full name or empty string>",
  "email": "<email or empty string>",
  "phone": "<phone or empty string>",
  "location": "<location or empty string>",
  "summary": "<brief factual summary from resume or empty string>",
  "skills": ["<exact skill 1>", "<exact skill 2>"],
  "experience": [
    {
      "company": "<company name>",
      "role": "<job title>",
      "duration": "<dates>",
      "highlights": ["<exact bullet point or achievement>"]
    }
  ],
  "projects": [
    {
      "name": "<exact project name>",
      "techStack": ["<tech used>"],
      "highlights": ["<what was built / impact>"]
    }
  ],
  "education": [
    {
      "institution": "<college/university name>",
      "degree": "<degree & major>",
      "year": "<graduation year or range>",
      "score": "<CGPA/GPA/percentage if listed>"
    }
  ],
  "certifications": ["<certification name>"],
  "achievements": ["<award or achievement>"]
}`;

  try {
    const result = await provider.complete({
      messages: [
        {
          role: 'system',
          content: 'You are a precise resume parser. Extract every fact accurately without hallucinating. Respond ONLY with valid JSON.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      maxTokens: 2400,
      jsonMode: true,
    });

    const parsed = safeParseJson<Partial<StructuredResume>>(result.content);
    if (!parsed) return null;

    return {
      name: typeof parsed.name === 'string' ? parsed.name.trim() || undefined : undefined,
      email: typeof parsed.email === 'string' ? parsed.email.trim() || undefined : undefined,
      phone: typeof parsed.phone === 'string' ? parsed.phone.trim() || undefined : undefined,
      location: typeof parsed.location === 'string' ? parsed.location.trim() || undefined : undefined,
      summary: typeof parsed.summary === 'string' ? parsed.summary.trim() || undefined : undefined,
      skills: Array.isArray(parsed.skills) ? parsed.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0) : [],
      experience: Array.isArray(parsed.experience)
        ? parsed.experience.filter((e) => e && typeof e.company === 'string').map((e) => ({
            company: e.company.trim(),
            role: typeof e.role === 'string' ? e.role.trim() : '',
            duration: typeof e.duration === 'string' ? e.duration.trim() : undefined,
            highlights: Array.isArray(e.highlights) ? e.highlights.filter((h): h is string => typeof h === 'string') : [],
          }))
        : [],
      projects: Array.isArray(parsed.projects)
        ? parsed.projects.filter((p) => p && typeof p.name === 'string').map((p) => ({
            name: p.name.trim(),
            techStack: Array.isArray(p.techStack) ? p.techStack.filter((t): t is string => typeof t === 'string') : [],
            highlights: Array.isArray(p.highlights) ? p.highlights.filter((h): h is string => typeof h === 'string') : [],
          }))
        : [],
      education: Array.isArray(parsed.education)
        ? parsed.education.filter((ed) => ed && typeof ed.institution === 'string').map((ed) => ({
            institution: ed.institution.trim(),
            degree: typeof ed.degree === 'string' ? ed.degree.trim() : '',
            year: typeof ed.year === 'string' ? ed.year.trim() : undefined,
            score: typeof ed.score === 'string' ? ed.score.trim() : undefined,
          }))
        : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications.filter((c): c is string => typeof c === 'string') : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.filter((a): a is string => typeof a === 'string') : [],
    };
  } catch (err) {
    console.warn('[ResumeParser] AI structuring failed:', err);
    return null;
  }
}

export function formatStructuredResumeForPrompt(
  structured?: StructuredResume | null,
  rawText?: string
): string {
  const parts: string[] = [];

  if (structured) {
    if (structured.name) parts.push(`Name: ${structured.name}`);
    if (structured.location) parts.push(`Location: ${structured.location}`);
    if (structured.summary) parts.push(`Summary: ${structured.summary}`);
    if (structured.skills.length > 0) {
      parts.push(`Skills: ${structured.skills.join(', ')}`);
    }
    if (structured.experience.length > 0) {
      parts.push(
        `Experience:\n${structured.experience
          .map(
            (e) =>
              `- ${e.role} at ${e.company}${e.duration ? ` (${e.duration})` : ''}` +
              (e.highlights.length ? `\n  * ${e.highlights.join('\n  * ')}` : '')
          )
          .join('\n')}`
      );
    }
    if (structured.projects.length > 0) {
      parts.push(
        `Projects:\n${structured.projects
          .map(
            (p) =>
              `- ${p.name}${p.techStack?.length ? ` [${p.techStack.join(', ')}]` : ''}` +
              (p.highlights.length ? `\n  * ${p.highlights.join('\n  * ')}` : '')
          )
          .join('\n')}`
      );
    }
    if (structured.education.length > 0) {
      parts.push(
        `Education:\n${structured.education
          .map(
            (ed) =>
              `- ${ed.degree} — ${ed.institution}${ed.year ? ` (${ed.year})` : ''}${ed.score ? `, ${ed.score}` : ''}`
          )
          .join('\n')}`
      );
    }
    if (structured.certifications.length > 0) {
      parts.push(`Certifications: ${structured.certifications.join('; ')}`);
    }
    if (structured.achievements.length > 0) {
      parts.push(`Achievements: ${structured.achievements.join('; ')}`);
    }
  }

  if (rawText && rawText.trim().length > 0) {
    if (parts.length > 0) {
      parts.push(`\nRAW RESUME EXCERPT (for exact verification):\n${rawText.slice(0, 3500)}`);
    } else {
      parts.push(rawText.slice(0, 6000));
    }
  }

  return parts.join('\n\n');
}
