import { NextRequest, NextResponse } from 'next/server';
import { groqProvider } from '@/lib/ai/groq';
import {
  cleanResumeText,
  extractResumeTextFromFile,
  structureResumeWithAI,
} from '@/lib/interview/resume-parser';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_RESUME_CHARS = 12000;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('resume');

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'No resume file provided.' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: 'The uploaded file is empty.' }, { status: 400 });
    }

    if (file.size > MAX_RESUME_BYTES) {
      return NextResponse.json({ error: 'Resume file is too large (max 10 MB).' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const extraction = await extractResumeTextFromFile(buffer, file.name, file.type);
    const cleanedText = cleanResumeText(extraction.text);

    if (cleanedText.length < 30 || !extraction.quality.isUsable) {
      return NextResponse.json(
        {
          error: `Could not accurately extract readable text from this file (${extraction.quality.reason}). Please upload a clearer PDF, DOCX, or TXT resume — or paste your resume text below.`,
        },
        { status: 400 }
      );
    }

    const truncated = cleanedText.slice(0, MAX_RESUME_CHARS);

    // Extract accurate structured profile (Name, Skills, Experience, Projects, Education, etc.)
    const structured = await structureResumeWithAI(groqProvider, truncated);

    return NextResponse.json({
      fileName: file.name,
      text: truncated,
      charCount: truncated.length,
      truncated: cleanedText.length > MAX_RESUME_CHARS,
      method: extraction.method,
      pageCount: extraction.pageCount,
      quality: extraction.quality,
      structured,
      preview: truncated.slice(0, 320),
    });
  } catch (error) {
    console.error('[/api/interview/parse-resume] Error:', error);
    const detail = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json(
      { error: `Failed to parse resume file (${detail}). Please try another PDF, DOCX, or TXT file.` },
      { status: 500 }
    );
  }
}
