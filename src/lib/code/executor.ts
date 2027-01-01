import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const EXECUTION_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'sql',
  'c',
  'cpp',
  'java',
  'go',
  'rust',
  'csharp',
] as const;

export type ExecutionLanguage = (typeof EXECUTION_LANGUAGES)[number];

const LANGUAGE_ALIASES: Record<string, ExecutionLanguage> = {
  js: 'javascript',
  node: 'javascript',
  nodejs: 'javascript',
  'node.js': 'javascript',
  ts: 'typescript',
  py: 'python',
  python3: 'python',
  'python 3': 'python',
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  golang: 'go',
};

export function normalizeExecutionLanguage(input: unknown): ExecutionLanguage | null {
  const raw = String(input ?? '').toLowerCase().trim();
  if (!raw) return null;
  const normalized = LANGUAGE_ALIASES[raw] ?? raw;
  return (EXECUTION_LANGUAGES as readonly string[]).includes(normalized)
    ? (normalized as ExecutionLanguage)
    : null;
}

export function languageDisplayName(language: ExecutionLanguage): string {
  switch (language) {
    case 'javascript':
      return 'JavaScript (Node.js)';
    case 'typescript':
      return 'TypeScript';
    case 'python':
      return 'Python 3';
    case 'sql':
      return 'SQL (SQLite)';
    case 'c':
      return 'C (GCC)';
    case 'cpp':
      return 'C++ (G++)';
    case 'java':
      return 'Java';
    case 'go':
      return 'Go';
    case 'rust':
      return 'Rust';
    case 'csharp':
      return 'C#';
  }
}

export interface ExecutionResult {
  language: ExecutionLanguage;
  runtime: string;
  mode: 'local' | 'remote';
  stdout: string;
  stderr: string;
  compileOutput?: string;
  exitCode: number | null;
  isError: boolean;
  timedOut: boolean;
  durationMs: number;
  output: string;
}

interface ProcessOutcome {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  spawnError?: string;
  truncated: boolean;
}

const MAX_OUTPUT_BYTES = 128 * 1024;
const RUN_TIMEOUT_MS = 8000;
const COMPILE_TIMEOUT_MS = 20000;
const REMOTE_TIMEOUT_MS = 20000;
// Wandbox's Go and Rust toolchains can take noticeably longer than the others.
const SLOW_REMOTE_LANGUAGES: ReadonlySet<ExecutionLanguage> = new Set(['go', 'rust']);
const SLOW_REMOTE_TIMEOUT_MS = 45000;

/** Minimal environment so candidate code never receives server secrets. */
function sandboxEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const keys =
    process.platform === 'win32'
      ? [
          'PATH',
          'Path',
          'SystemRoot',
          'ComSpec',
          'PATHEXT',
          'TEMP',
          'TMP',
          'USERPROFILE',
          'HOME',
          'WINDIR',
          'OS',
          'NUMBER_OF_PROCESSORS',
          'PROCESSOR_ARCHITECTURE',
          'APPDATA',
          'LOCALAPPDATA',
          'ProgramFiles',
          'ProgramFiles(x86)',
          'ProgramData',
        ]
      : ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'USER'];
  const env: Record<string, string | undefined> = {};
  for (const key of keys) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  if (process.platform === 'win32') {
    env.PATH = process.env.PATH || process.env.Path || '';
  }
  return { ...env, ...extra } as NodeJS.ProcessEnv;
}

function killProcessTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(pid), '/t', '/f'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } catch {
      // best effort
    }
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // best effort
    }
  }
}

function runProcess(
  command: string,
  args: string[],
  options: { cwd: string; timeoutMs: number; env?: NodeJS.ProcessEnv }
): Promise<ProcessOutcome> {
  return new Promise((resolve) => {
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let truncated = false;
    let timedOut = false;
    let settled = false;
    let spawnError: string | undefined;
    const timers: {
      run?: ReturnType<typeof setTimeout>;
      safety?: ReturnType<typeof setTimeout>;
    } = {};

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null) => {
      if (settled) return;
      settled = true;
      if (timers.run) clearTimeout(timers.run);
      if (timers.safety) clearTimeout(timers.safety);
      resolve({
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
        exitCode,
        signal,
        timedOut,
        spawnError,
        truncated,
      });
    };

    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env ?? sandboxEnv(),
        windowsHide: true,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({
        stdout: '',
        stderr: '',
        exitCode: null,
        signal: null,
        timedOut: false,
        spawnError: err instanceof Error ? err.message : String(err),
        truncated: false,
      });
      return;
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdoutBytes >= MAX_OUTPUT_BYTES) {
        truncated = true;
        return;
      }
      const remaining = MAX_OUTPUT_BYTES - stdoutBytes;
      const piece = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stdoutChunks.push(piece);
      stdoutBytes += piece.length;
      if (piece.length < chunk.length) truncated = true;
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderrBytes >= MAX_OUTPUT_BYTES) {
        truncated = true;
        return;
      }
      const remaining = MAX_OUTPUT_BYTES - stderrBytes;
      const piece = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      stderrChunks.push(piece);
      stderrBytes += piece.length;
      if (piece.length < chunk.length) truncated = true;
    });

    timers.run = setTimeout(() => {
      timedOut = true;
      killProcessTree(child.pid);
      timers.safety = setTimeout(() => finish(null, null), 2000);
    }, options.timeoutMs);

    child.on('error', (err) => {
      spawnError = err.message;
      finish(null, null);
    });

    child.on('close', (code, signal) => {
      finish(code, signal);
    });
  });
}

interface RuntimeCandidate {
  command: string;
  baseArgs?: string[];
  versionArgs?: string[];
}

interface ResolvedRuntime {
  command: string;
  baseArgs: string[];
  version: string;
}

const runtimeCache = new Map<string, Promise<ResolvedRuntime | null>>();

async function probeRuntime(key: string, candidates: RuntimeCandidate[]): Promise<ResolvedRuntime | null> {
  const cached = runtimeCache.get(key);
  if (cached) return cached;

  const pending = (async () => {
    for (const candidate of candidates) {
      const probe = await runProcess(
        candidate.command,
        candidate.versionArgs ?? ['--version'],
        { cwd: tmpdir(), timeoutMs: 4000, env: sandboxEnv() }
      );
      if (probe.spawnError) continue;
      const text = (probe.stdout || probe.stderr).trim();
      if (probe.exitCode === 0 || text) {
        const version = text.split(/\r?\n/)[0]?.trim() || candidate.command;
        return {
          command: candidate.command,
          baseArgs: candidate.baseArgs ?? [],
          version,
        };
      }
    }
    return null;
  })();

  runtimeCache.set(key, pending);
  return pending;
}

function resolveNode(): Promise<ResolvedRuntime | null> {
  return probeRuntime('node', [
    { command: 'node', versionArgs: ['--version'] },
    {
      command: process.execPath,
      versionArgs: ['--version'],
    },
  ]);
}

function resolvePython(): Promise<ResolvedRuntime | null> {
  const candidates: RuntimeCandidate[] = [];
  if (process.env.PYTHON_PATH) {
    candidates.push({ command: process.env.PYTHON_PATH, versionArgs: ['--version'] });
  }
  candidates.push(
    { command: 'python', versionArgs: ['--version'] },
    { command: 'python3', versionArgs: ['--version'] },
    { command: 'py', baseArgs: ['-3'], versionArgs: ['-3', '--version'] }
  );
  return probeRuntime('python', candidates);
}

function resolveCompiler(
  key: string,
  command: string,
  versionArgs: string[] = ['--version']
): Promise<ResolvedRuntime | null> {
  return probeRuntime(key, [{ command, versionArgs }]);
}

function resolveCsc(): Promise<ResolvedRuntime | null> {
  if (process.env.CSC_PATH && existsSync(process.env.CSC_PATH)) {
    return Promise.resolve({ command: process.env.CSC_PATH, baseArgs: ['/nologo'], version: 'csc (.NET Framework)' });
  }
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
      'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
    ];
    for (const candidate of candidates) {
      if (existsSync(/* turbopackIgnore: true */ candidate)) {
        return Promise.resolve({ command: candidate, baseArgs: ['/nologo'], version: 'csc (.NET Framework)' });
      }
    }
  }
  return Promise.resolve(null);
}

function formatProcessOutput(params: {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal?: NodeJS.Signals | null;
  timedOut: boolean;
  timeoutMs: number;
  spawnError?: string;
  truncated?: boolean;
  compileOutput?: string;
  compileFailed?: boolean;
}): string {
  const stdout = params.stdout.trimEnd();
  const stderr = params.stderr.trimEnd();
  const compile = (params.compileOutput || '').trimEnd();

  if (params.spawnError) {
    return `Could not start runtime: ${params.spawnError}`;
  }

  if (params.compileFailed) {
    const detail = compile || stderr || stdout || '(compiler produced no output)';
    return `Compilation failed (exit code ${params.exitCode ?? 'unknown'}):\n${detail}`;
  }

  const parts: string[] = [];
  if (params.timedOut) {
    parts.push(
      `Execution timed out after ${Math.round(params.timeoutMs / 1000)}s and was terminated.`
    );
    if (stdout) parts.push(`[stdout]\n${stdout}`);
    if (stderr) parts.push(`[stderr]\n${stderr}`);
    return parts.join('\n\n');
  }

  if (compile) {
    parts.push(`[compiler]\n${compile}`);
  }

  if (params.exitCode === 0) {
    if (stdout) parts.push(stdout);
    if (stderr) parts.push(`[stderr]\n${stderr}`);
    if (parts.length === 0) {
      parts.push('> Program ran successfully (exit code 0) with no output.');
    }
  } else if (params.exitCode !== null) {
    if (stdout) parts.push(stdout);
    if (stderr) parts.push(`[stderr]\n${stderr}`);
    if (!stdout && !stderr) {
      parts.push(`Program exited with code ${params.exitCode}.`);
    }
    parts.push(`[exit code: ${params.exitCode}]`);
  } else {
    if (stdout) parts.push(stdout);
    if (stderr) parts.push(`[stderr]\n${stderr}`);
    parts.push(
      params.signal
        ? `Program terminated by signal ${params.signal}.`
        : 'Program terminated without an exit code.'
    );
  }

  if (params.truncated) {
    parts.push(`[output truncated at ${Math.round(MAX_OUTPUT_BYTES / 1024)} KB]`);
  }

  return parts.join('\n\n');
}

function buildLocalResult(params: {
  language: ExecutionLanguage;
  runtime: string;
  outcome: ProcessOutcome;
  timeoutMs: number;
  durationMs: number;
  compileOutput?: string;
  compileFailed?: boolean;
}): ExecutionResult {
  const isError = Boolean(
    params.outcome.spawnError ||
      params.outcome.timedOut ||
      params.compileFailed ||
      params.outcome.exitCode !== 0
  );
  const compileOutput = (params.compileOutput || '').trim() || undefined;
  const output = formatProcessOutput({
    stdout: params.outcome.stdout,
    stderr: params.outcome.stderr,
    exitCode: params.outcome.exitCode,
    signal: params.outcome.signal,
    timedOut: params.outcome.timedOut,
    timeoutMs: params.timeoutMs,
    spawnError: params.outcome.spawnError,
    truncated: params.outcome.truncated,
    compileOutput,
    compileFailed: params.compileFailed,
  });
  return {
    language: params.language,
    runtime: params.runtime,
    mode: 'local',
    stdout: params.outcome.stdout,
    stderr: params.outcome.stderr,
    compileOutput,
    exitCode: params.outcome.exitCode,
    isError,
    timedOut: params.outcome.timedOut,
    durationMs: params.durationMs,
    output,
  };
}

function detectJavaClassName(code: string): string | null {
  const publicMatch = code.match(
    /\bpublic\s+(?:final\s+|abstract\s+|sealed\s+)?(?:class|record|enum)\s+([A-Za-z_$][\w$]*)/
  );
  if (publicMatch) return publicMatch[1];
  const mainMatch = code.match(
    /\bclass\s+([A-Za-z_$][\w$]*)[^{]*\{[\s\S]*?static\s+void\s+main\s*\(/
  );
  if (mainMatch) return mainMatch[1];
  const anyClass = code.match(/\bclass\s+([A-Za-z_$][\w$]*)/);
  return anyClass ? anyClass[1] : null;
}

async function executeLocal(
  language: ExecutionLanguage,
  code: string,
  startedAt: number
): Promise<ExecutionResult | null> {
  if (language === 'sql') return null;
  const dir = await mkdtemp(path.join(tmpdir(), 'veyrivo-run-'));
  const exeName = process.platform === 'win32' ? 'main.exe' : 'main';

  try {
    switch (language) {
      case 'javascript': {
        const node = await resolveNode();
        if (!node) return null;
        await writeFile(path.join(dir, 'main.js'), code, 'utf8');
        const outcome = await runProcess(node.command, [...node.baseArgs, 'main.js'], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv(),
        });
        return buildLocalResult({
          language,
          runtime: `${node.version} (local)`,
          outcome,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
        });
      }

      case 'typescript': {
        const node = await resolveNode();
        if (!node) return null;
        let ts: typeof import('typescript');
        try {
          ts = await import('typescript');
        } catch {
          return null;
        }
        const transpiled = ts.transpileModule(code, {
          fileName: 'main.ts',
          reportDiagnostics: true,
          compilerOptions: {
            target: ts.ScriptTarget.ES2020,
            module: ts.ModuleKind.CommonJS,
            esModuleInterop: true,
            strict: false,
          },
        });
        const errors = (transpiled.diagnostics ?? []).filter(
          (d) => d.category === ts.DiagnosticCategory.Error
        );
        if (errors.length > 0) {
          const messages = errors.map((diagnostic) => {
            const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
            if (diagnostic.start !== undefined && diagnostic.file) {
              const pos = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
              return `line ${pos.line + 1}: ${message}`;
            }
            return message;
          });
          const outcome: ProcessOutcome = {
            stdout: '',
            stderr: messages.join('\n'),
            exitCode: 1,
            signal: null,
            timedOut: false,
            truncated: false,
          };
          const result = buildLocalResult({
            language,
            runtime: `TypeScript ${ts.version} → ${node.version} (local)`,
            outcome,
            timeoutMs: RUN_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: messages.join('\n'),
            compileFailed: true,
          });
          return { ...result, stderr: messages.join('\n') };
        }
        await writeFile(path.join(dir, 'main.cjs'), transpiled.outputText, 'utf8');
        const outcome = await runProcess(node.command, [...node.baseArgs, 'main.cjs'], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv(),
        });
        return buildLocalResult({
          language,
          runtime: `TypeScript ${ts.version} → ${node.version} (local)`,
          outcome,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
        });
      }

      case 'python': {
        const python = await resolvePython();
        if (!python) return null;
        await writeFile(path.join(dir, 'main.py'), code, 'utf8');
        const outcome = await runProcess(python.command, [...python.baseArgs, '-u', 'main.py'], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv({
            PYTHONIOENCODING: 'utf-8',
            PYTHONDONTWRITEBYTECODE: '1',
            PYTHONUNBUFFERED: '1',
          }),
        });
        return buildLocalResult({
          language,
          runtime: `${python.version} (local)`,
          outcome,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
        });
      }

      case 'c':
      case 'cpp': {
        const compiler =
          language === 'c'
            ? await resolveCompiler('gcc', 'gcc')
            : await resolveCompiler('g++', 'g++');
        if (!compiler) return null;
        const source = language === 'c' ? 'main.c' : 'main.cpp';
        await writeFile(path.join(dir, source), code, 'utf8');
        const compile = await runProcess(
          compiler.command,
          [
            '-O2',
            language === 'c' ? '-std=c11' : '-std=c++17',
            '-o',
            exeName,
            source,
          ],
          { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, env: sandboxEnv() }
        );
        const compileText = [compile.stderr.trim(), compile.stdout.trim()]
          .filter(Boolean)
          .join('\n');
        if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
          return buildLocalResult({
            language,
            runtime: `${compiler.version} (local)`,
            outcome: { ...compile, stderr: compileText },
            timeoutMs: COMPILE_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: compileText,
            compileFailed: true,
          });
        }
        const run = await runProcess(path.join(dir, exeName), [], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv(),
        });
        return buildLocalResult({
          language,
          runtime: `${compiler.version} (local)`,
          outcome: run,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
          compileOutput: compileText,
        });
      }

      case 'java': {
        const javac = await resolveCompiler('javac', 'javac', ['-version']);
        const java = await resolveCompiler('java', 'java', ['-version']);
        if (!javac || !java) return null;
        const className = detectJavaClassName(code) || 'Main';
        await writeFile(path.join(dir, `${className}.java`), code, 'utf8');
        const compile = await runProcess(
          javac.command,
          ['-encoding', 'UTF-8', '-d', '.', `${className}.java`],
          { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, env: sandboxEnv() }
        );
        const compileText = [compile.stderr.trim(), compile.stdout.trim()]
          .filter(Boolean)
          .join('\n');
        if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
          return buildLocalResult({
            language,
            runtime: `${javac.version} (local)`,
            outcome: { ...compile, stderr: compileText },
            timeoutMs: COMPILE_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: compileText,
            compileFailed: true,
          });
        }
        const run = await runProcess(
          java.command,
          ['-Dfile.encoding=UTF-8', '-cp', '.', className],
          { cwd: dir, timeoutMs: RUN_TIMEOUT_MS, env: sandboxEnv() }
        );
        return buildLocalResult({
          language,
          runtime: `${java.version} (local)`,
          outcome: run,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
          compileOutput: compileText,
        });
      }

      case 'go': {
        const go = await resolveCompiler('go', 'go', ['version']);
        if (!go) return null;
        await writeFile(path.join(dir, 'main.go'), code, 'utf8');
        const env = sandboxEnv({ GO111MODULE: 'off', GOTOOLCHAIN: 'local' });
        const compile = await runProcess(
          go.command,
          ['build', '-o', exeName, 'main.go'],
          { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, env }
        );
        const compileText = [compile.stderr.trim(), compile.stdout.trim()]
          .filter(Boolean)
          .join('\n');
        if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
          return buildLocalResult({
            language,
            runtime: `${go.version} (local)`,
            outcome: { ...compile, stderr: compileText },
            timeoutMs: COMPILE_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: compileText,
            compileFailed: true,
          });
        }
        const run = await runProcess(path.join(dir, exeName), [], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env,
        });
        return buildLocalResult({
          language,
          runtime: `${go.version} (local)`,
          outcome: run,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
          compileOutput: compileText,
        });
      }

      case 'rust': {
        const rustc = await resolveCompiler('rustc', 'rustc');
        if (!rustc) return null;
        await writeFile(path.join(dir, 'main.rs'), code, 'utf8');
        const compile = await runProcess(
          rustc.command,
          ['-O', 'main.rs', '-o', exeName],
          { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, env: sandboxEnv() }
        );
        const compileText = [compile.stderr.trim(), compile.stdout.trim()]
          .filter(Boolean)
          .join('\n');
        if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
          return buildLocalResult({
            language,
            runtime: `${rustc.version} (local)`,
            outcome: { ...compile, stderr: compileText },
            timeoutMs: COMPILE_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: compileText,
            compileFailed: true,
          });
        }
        const run = await runProcess(path.join(dir, exeName), [], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv(),
        });
        return buildLocalResult({
          language,
          runtime: `${rustc.version} (local)`,
          outcome: run,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
          compileOutput: compileText,
        });
      }

      case 'csharp': {
        const dotnet = await resolveCompiler('dotnet', 'dotnet');
        if (dotnet) {
          const major = dotnet.version.match(/(\d+)\./)?.[1] || '9';
          const framework = `net${major}.0`;
          await writeFile(path.join(dir, 'Program.cs'), code, 'utf8');
          await writeFile(
            path.join(dir, 'app.csproj'),
            `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${framework}</TargetFramework>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <AssemblyName>main</AssemblyName>
  </PropertyGroup>
</Project>
`,
            'utf8'
          );
          const env = sandboxEnv({
            DOTNET_CLI_TELEMETRY_OPTOUT: '1',
            DOTNET_NOLOGO: '1',
            DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
          });
          const compile = await runProcess(
            dotnet.command,
            ['build', 'app.csproj', '-nologo', '-v', 'q', '-clp:ErrorsOnly', '-o', 'out'],
            { cwd: dir, timeoutMs: 30000, env }
          );
          const compileText = [compile.stderr.trim(), compile.stdout.trim()]
            .filter(Boolean)
            .join('\n');
          if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
            return buildLocalResult({
              language,
              runtime: `.NET SDK ${dotnet.version} (local)`,
              outcome: { ...compile, stderr: compileText },
              timeoutMs: 30000,
              durationMs: Date.now() - startedAt,
              compileOutput: compileText,
              compileFailed: true,
            });
          }
          const run = await runProcess(path.join(dir, 'out', exeName), [], {
            cwd: dir,
            timeoutMs: RUN_TIMEOUT_MS,
            env,
          });
          return buildLocalResult({
            language,
            runtime: `.NET SDK ${dotnet.version} (${framework}, local)`,
            outcome: run,
            timeoutMs: RUN_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
          });
        }
        const csc = await resolveCsc();
        if (!csc) return null;
        await writeFile(path.join(dir, 'Program.cs'), code, 'utf8');
        const compile = await runProcess(
          csc.command,
          [...csc.baseArgs, '/out:main.exe', 'Program.cs'],
          { cwd: dir, timeoutMs: COMPILE_TIMEOUT_MS, env: sandboxEnv() }
        );
        const compileText = [compile.stdout.trim(), compile.stderr.trim()]
          .filter(Boolean)
          .join('\n');
        if (compile.spawnError || compile.timedOut || compile.exitCode !== 0) {
          return buildLocalResult({
            language,
            runtime: `${csc.version} (local)`,
            outcome: { ...compile, stdout: compileText },
            timeoutMs: COMPILE_TIMEOUT_MS,
            durationMs: Date.now() - startedAt,
            compileOutput: compileText,
            compileFailed: true,
          });
        }
        const run = await runProcess(path.join(dir, 'main.exe'), [], {
          cwd: dir,
          timeoutMs: RUN_TIMEOUT_MS,
          env: sandboxEnv(),
        });
        return buildLocalResult({
          language,
          runtime: `${csc.version} (local)`,
          outcome: run,
          timeoutMs: RUN_TIMEOUT_MS,
          durationMs: Date.now() - startedAt,
        });
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      language,
      runtime: `${languageDisplayName(language)} (local)`,
      mode: 'local',
      stdout: '',
      stderr: message,
      exitCode: 1,
      isError: true,
      timedOut: false,
      durationMs: Date.now() - startedAt,
      output: `Could not execute ${languageDisplayName(language)}: ${message}`,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

const WANDBOX_COMPILERS: Record<Exclude<ExecutionLanguage, 'sql'>, string> = {
  javascript: 'nodejs-20.17.0',
  typescript: 'typescript-5.6.2',
  python: 'cpython-3.14.10',
  c: 'gcc-13.2.0-c',
  cpp: 'gcc-13.2.0',
  java: 'openjdk-jdk-21+35',
  csharp: 'mono-6.12.0.199',
  go: 'go-1.27.4',
  rust: 'rust-1.99.1',
};

async function executeRemote(
  language: Exclude<ExecutionLanguage, 'sql'>,
  code: string,
  startedAt: number
): Promise<ExecutionResult> {
  const compiler = WANDBOX_COMPILERS[language];
  const timeoutMs = SLOW_REMOTE_LANGUAGES.has(language) ? SLOW_REMOTE_TIMEOUT_MS : REMOTE_TIMEOUT_MS;
  let payloadCode = code;
  if (language === 'java') {
    // Wandbox stores the source as prog.java. A public top-level class would be
    // rejected purely because of the file name, so strip the top-level `public`
    // modifier (same runtime semantics) to avoid a false compile error.
    payloadCode = code.replace(
      /\bpublic\s+(?=(?:final\s+|abstract\s+|sealed\s+)?(?:class|record|enum)\b)/,
      ''
    );
  }

  try {
    const res = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler, code: payloadCode }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return {
        language,
        runtime: `${compiler} (Wandbox remote)`,
        mode: 'remote',
        stdout: '',
        stderr: '',
        exitCode: 1,
        isError: true,
        timedOut: false,
        durationMs: Date.now() - startedAt,
        output: `Online compiler unavailable (HTTP ${res.status}). The local ${languageDisplayName(language)} toolchain is not installed on this server, so the code could not be run.`,
      };
    }

    const data = (await res.json()) as {
      status?: string;
      signal?: string;
      compiler_output?: string;
      compiler_error?: string;
      compiler_message?: string;
      program_output?: string;
      program_error?: string;
      program_message?: string;
    };

    const status = String(data.status ?? '1');
    const exitCode = Number.parseInt(status, 10);
    const stdout = data.program_output ?? '';
    const stderr = data.program_error ?? '';
    const compilerText = [data.compiler_error, data.compiler_output, data.compiler_message]
      .filter((t) => t && t.trim())
      .join('\n')
      .trim();
    const exitZero = status === '0';
    const compileFailed = !exitZero && Boolean(compilerText) && !stderr.trim() && !stdout.trim();
    const normalizedExit = Number.isFinite(exitCode) ? exitCode : exitZero ? 0 : 1;

    const output = compileFailed
      ? `Compilation failed (exit code ${normalizedExit}):\n${compilerText}`
      : formatProcessOutput({
          stdout,
          stderr,
          exitCode: normalizedExit,
          timedOut: false,
          timeoutMs,
          compileOutput: exitZero ? compilerText : undefined,
        });

    return {
      language,
      runtime: `${compiler} (Wandbox remote)`,
      mode: 'remote',
      stdout,
      stderr: compileFailed ? compilerText : stderr,
      compileOutput: compilerText || undefined,
      exitCode: normalizedExit,
      isError: !exitZero,
      timedOut: false,
      durationMs: Date.now() - startedAt,
      output,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const timedOut =
      err instanceof Error &&
      (err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        /aborted|timeout/i.test(message));
    return {
      language,
      runtime: `${compiler} (Wandbox remote)`,
      mode: 'remote',
      stdout: '',
      stderr: message,
      exitCode: null,
      isError: true,
      timedOut,
      durationMs: Date.now() - startedAt,
      output: timedOut
        ? `The online ${languageDisplayName(language)} compiler timed out after ${Math.round(timeoutMs / 1000)}s. The local toolchain is not installed on this server, so the code could not be run.`
        : `Could not execute ${languageDisplayName(language)}: the local toolchain is not installed and the online compiler could not be reached (${message}).`,
    };
  }
}

export async function executeCode(
  language: ExecutionLanguage,
  code: string
): Promise<ExecutionResult> {
  const startedAt = Date.now();
  if (language === 'sql') {
    return {
      language,
      runtime: 'SQLite (sql.js, local)',
      mode: 'local',
      stdout: '',
      stderr: '',
      exitCode: 1,
      isError: true,
      timedOut: false,
      durationMs: 0,
      output: 'SQL queries are executed by the SQL workspace runner, not the code executor.',
    };
  }
  const local = await executeLocal(language, code, startedAt);
  if (local) return local;
  return executeRemote(language, code, startedAt);
}
