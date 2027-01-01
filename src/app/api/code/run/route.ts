import { NextRequest, NextResponse } from 'next/server';
import { executeSql } from '@/lib/code/sql-runner';
import {
  EXECUTION_LANGUAGES,
  executeCode,
  normalizeExecutionLanguage,
} from '@/lib/code/executor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        {
          output: 'Invalid request body. Send { "code": "...", "language": "..." }.',
          isError: true,
          status: 1,
          exitCode: 1,
        },
        { status: 400 }
      );
    }

    const { code, language } = body as { code?: unknown; language?: unknown };

    if (typeof code !== 'string' || !code.trim()) {
      return NextResponse.json(
        {
          output: 'No code provided. Write your solution in the editor first.',
          isError: true,
          status: 1,
          exitCode: 1,
        },
        { status: 400 }
      );
    }

    // Strictly honor the language the candidate selected. Never guess or
    // silently switch languages based on the code's syntax.
    const normalized = normalizeExecutionLanguage(language);
    if (!normalized) {
      return NextResponse.json(
        {
          output: `Unsupported language "${String(language ?? '')}". Supported languages: ${EXECUTION_LANGUAGES.join(', ')}.`,
          isError: true,
          status: 1,
          exitCode: 1,
          language: null,
        },
        { status: 400 }
      );
    }

    if (normalized === 'sql') {
      const sqlRes = await executeSql(code);
      const exitCode = sqlRes.isError ? 1 : 0;
      return NextResponse.json({
        output: sqlRes.formattedTable,
        stdout: sqlRes.formattedTable,
        stderr: sqlRes.error || '',
        isError: sqlRes.isError,
        status: exitCode,
        exitCode,
        timedOut: false,
        durationMs: Date.now() - startTime,
        language: 'sql',
        runtime: 'SQLite (sql.js, local)',
        executionMode: 'local',
        detectedLanguage: 'sql',
        tableData: {
          columns: sqlRes.columns,
          values: sqlRes.values,
          rowCount: sqlRes.rowCount,
        },
      });
    }

    const result = await executeCode(normalized, code);
    return NextResponse.json({
      output: result.output,
      stdout: result.stdout,
      stderr: result.stderr,
      compileOutput: result.compileOutput,
      isError: result.isError,
      status: result.exitCode,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      durationMs: result.durationMs ?? Date.now() - startTime,
      language: result.language,
      runtime: result.runtime,
      executionMode: result.mode,
      detectedLanguage: result.language,
    });
  } catch (err: unknown) {
    console.error('Code runner error:', err);
    return NextResponse.json(
      {
        output: `Internal error while running code: ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
        status: 1,
        exitCode: 1,
        timedOut: false,
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}
