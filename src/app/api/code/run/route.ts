import { NextRequest, NextResponse } from 'next/server';
import vm from 'node:vm';
import { executeSql } from '@/lib/code/sql-runner';

const WANDBOX_COMPILERS: Record<string, string> = {
  javascript: 'nodejs-20.17.0',
  js: 'nodejs-20.17.0',
  node: 'nodejs-20.17.0',
  'node.js': 'nodejs-20.17.0',
  typescript: 'typescript-5.6.2',
  ts: 'typescript-5.6.2',
  python: 'cpython-3.12.7',
  py: 'cpython-3.12.7',
  python3: 'cpython-3.12.7',
  cpp: 'gcc-13.2.0',
  'c++': 'gcc-13.2.0',
  c: 'gcc-13.2.0',
  java: 'openjdk-jdk-21+35',
  csharp: 'dotnet-8.0.100',
  go: 'go-1.22.0',
  rust: 'rust-1.80.0',
};

// Safe in-process JS sandbox fallback if remote sandbox times out
function runJsLocally(code: string): { output: string; isError: boolean } {
  const logs: string[] = [];
  const sandbox = {
    console: {
      log: (...args: unknown[]) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
      error: (...args: unknown[]) => logs.push('[error] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
      warn: (...args: unknown[]) => logs.push('[warn] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
      info: (...args: unknown[]) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
    },
    // Python-like print support for convenience if user calls print() in JS
    print: (...args: unknown[]) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
    Math,
    Date,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
  };

  try {
    const context = vm.createContext(sandbox);
    const script = new vm.Script(code);
    const result = script.runInContext(context, { timeout: 3000 });
    
    if (logs.length === 0 && result !== undefined) {
      logs.push(typeof result === 'object' ? JSON.stringify(result) : String(result));
    }
    
    return {
      output: logs.length > 0 ? logs.join('\n') : '> Code executed successfully with no output.',
      isError: false,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.stack || err.message : String(err);
    return {
      output: `Runtime Error: ${message}`,
      isError: true,
    };
  }
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  try {
    const body = await req.json();
    const { code, language = 'javascript' } = body;

    if (!code || typeof code !== 'string') {
      return NextResponse.json({ output: 'No code provided.', isError: true }, { status: 400 });
    }

    const cleanLang = (language || 'javascript').toLowerCase().trim();
    
    // Auto-detect Python code if user selected JavaScript or Node.js but wrote Python
    let targetLang = cleanLang;

    // Handle SQL queries directly in-memory with real relational database
    if (targetLang === 'sql') {
      const sqlRes = await executeSql(code);
      return NextResponse.json({
        output: sqlRes.formattedTable,
        isError: sqlRes.isError,
        status: sqlRes.isError ? 1 : 0,
        durationMs: Date.now() - startTime,
        detectedLanguage: 'sql (SQLite in-memory engine)',
        tableData: {
          columns: sqlRes.columns,
          values: sqlRes.values,
          rowCount: sqlRes.rowCount,
        },
      });
    }

    const looksLikePython = /^\s*print\s*\(|^\s*def\s+\w+\s*\(|^\s*elif\s+|^\s*import\s+(math|sys|os|collections)|^\s*from\s+\w+\s+import/m.test(code);
    if ((cleanLang === 'javascript' || cleanLang === 'node' || cleanLang === 'node.js') && looksLikePython) {
      // Check if it's pure Python syntax
      if (!/const |let |var |function |=>|===|console\.log/.test(code)) {
        targetLang = 'python';
      }
    }

    const compiler = WANDBOX_COMPILERS[targetLang] || WANDBOX_COMPILERS.javascript;

    // Attempt remote sandbox execution with Wandbox API
    try {
      const res = await fetch('https://wandbox.org/api/compile.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compiler,
          code,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = await res.json();
        const duration = Date.now() - startTime;
        const stdout = (data.program_output || '').trimEnd();
        const stderr = (data.program_error || data.compiler_error || data.compiler_message || '').trimEnd();
        const status = data.status; // '0' for success

        let finalOutput = '';
        let isError = false;

        if (status === '0') {
          finalOutput = stdout || (stderr ? `[Output]\n${stderr}` : '> Program finished with return code 0 (no output).');
          isError = false;
        } else {
          finalOutput = stderr || stdout || `Program exited with code ${status}`;
          isError = true;
        }

        return NextResponse.json({
          output: finalOutput,
          isError,
          status,
          durationMs: duration,
          detectedLanguage: targetLang,
        });
      }
    } catch (remoteErr) {
      console.warn('Wandbox execution failed, attempting fallback...', remoteErr);
    }

    // Fallback: If JavaScript, run in local VM sandbox
    if (targetLang === 'javascript' || targetLang === 'node' || targetLang === 'node.js') {
      const localRes = runJsLocally(code);
      return NextResponse.json({
        ...localRes,
        status: localRes.isError ? 1 : 0,
        durationMs: Date.now() - startTime,
        detectedLanguage: 'javascript (local vm)',
      });
    }

    return NextResponse.json({
      output: 'Execution service timed out. Please verify your code and try again.',
      isError: true,
    }, { status: 502 });

  } catch (err: unknown) {
    console.error('Code runner error:', err);
    return NextResponse.json({
      output: `Internal error: ${err instanceof Error ? err.message : String(err)}`,
      isError: true,
    }, { status: 500 });
  }
}
