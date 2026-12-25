"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  Loader2,
  Play,
  MonitorUp,
  RotateCcw,
  Sparkles,
  ShieldAlert,
  Terminal,
  Table as TableIcon,
  CheckCircle2,
  XCircle,
  FileCode,
  Layers,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { editor } from "monaco-editor";
import type { PlannedQuestion } from "@/lib/interview/question-bank";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-1 items-center justify-center text-slate-500 text-sm bg-[#1e1e1e]">
      <Loader2 className="h-5 w-5 animate-spin mr-2 text-primary" />
      Loading professional Monaco editor...
    </div>
  ),
});

const MONACO_LANG: Record<string, string> = {
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  java: "java",
  cpp: "cpp",
  c: "c",
  csharp: "csharp",
  sql: "sql",
  go: "go",
  rust: "rust",
};

type Props = {
  language: string;
  onLanguageChange: (lang: string) => void;
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  onSubmit?: () => void;
  onReset?: () => void;
  isRunning: boolean;
  output: string;
  codeStatus: "idle" | "success" | "error";
  tableData?: { columns: string[]; values: any[][]; rowCount: number } | null;
  screenShareActive: boolean;
  onStartScreenShare: () => void;
  onStopScreenShare?: () => void;
  onAnalyzeScreen: () => void;
  isAnalyzing: boolean;
  activeQuestion?: PlannedQuestion | null;
  questionIndex?: number;
  totalQuestions?: number;
  onNextQuestion?: () => void;
  onAskHint?: (question: PlannedQuestion) => void;
  readOnly?: boolean;
};

export function CodeEditorPanel({
  language,
  onLanguageChange,
  value,
  onChange,
  onRun,
  onSubmit,
  onReset,
  isRunning,
  output,
  codeStatus,
  tableData,
  screenShareActive,
  onStartScreenShare,
  onStopScreenShare,
  onAnalyzeScreen,
  isAnalyzing,
  activeQuestion,
  questionIndex = 0,
  totalQuestions = 1,
  onNextQuestion,
  onAskHint,
  readOnly = false,
}: Props) {
  const [activeConsoleTab, setActiveConsoleTab] = useState<"terminal" | "table" | "problem">("terminal");
  const [showProblemPane, setShowProblemPane] = useState(true);
  const [showHints, setShowHints] = useState(false);
  const [clipboardWarning, setClipboardWarning] = useState<string | null>(null);

  const handleMount = (ed: editor.IStandaloneCodeEditor) => {
    ed.updateOptions({
      minimap: { enabled: true },
      fontSize: 14,
      fontFamily: "'Fira Code', 'Cascadia Code', Consolas, monospace",
      fontLigatures: true,
      lineNumbers: "on",
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: language === "python" ? 4 : 2,
      wordWrap: "on",
      renderWhitespace: "selection",
      cursorBlinking: "smooth",
      smoothScrolling: true,
    });

    // ── Proctoring: Prevent Copy, Cut, Paste ──
    const blockClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      setClipboardWarning("📋 Proctoring Active: External copy/paste is restricted in interview mode. Please type your code or use screen sharing.");
      setTimeout(() => setClipboardWarning(null), 5000);
    };

    const dom = ed.getDomNode();
    dom?.addEventListener("copy", blockClipboard);
    dom?.addEventListener("cut", blockClipboard);
    dom?.addEventListener("paste", blockClipboard);
    dom?.addEventListener("contextmenu", (e) => e.preventDefault());
  };

  const isSql = language === "sql";

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 font-sans text-sm overflow-hidden min-h-0 select-none">
      {/* ── Proctoring Warning Toast ── */}
      {clipboardWarning && (
        <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-300 text-xs animate-in fade-in duration-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="font-medium">{clipboardWarning}</span>
        </div>
      )}

      {/* ── Top Toolbar: Language Selector, Screen Sharing, & Actions ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-800 bg-slate-900/90 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <FileCode className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold text-slate-300 hidden sm:inline">Language:</span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="bg-slate-800 text-slate-200 text-xs font-medium border border-slate-700 rounded-md px-2.5 py-1 outline-none focus:ring-1 focus:ring-primary cursor-pointer hover:border-slate-600 transition-colors"
            >
              <option value="javascript">JavaScript / Node.js</option>
              <option value="python">Python 3</option>
              <option value="sql">SQL (SQLite / Relational)</option>
              <option value="c">C (GCC)</option>
              <option value="cpp">C++ (GCC)</option>
              <option value="typescript">TypeScript</option>
              <option value="java">Java 21</option>
              <option value="go">Go</option>
              <option value="rust">Rust</option>
              <option value="csharp">C#</option>
            </select>
          </div>

          {activeQuestion && (
            <Button
              variant="outline"
              size="sm"
              className={`h-7 text-xs px-2.5 ${showProblemPane ? "border-blue-500/50 bg-blue-950/40 text-blue-300" : "border-slate-700 text-slate-300 hover:bg-slate-800"}`}
              onClick={() => setShowProblemPane((v) => !v)}
              title="Toggle question panel"
            >
              <BookOpen className="h-3 w-3 mr-1" />
              {showProblemPane ? "Hide Question" : "Show Question"}
              {showProblemPane ? <ChevronLeft className="h-3 w-3 ml-1" /> : <ChevronRight className="h-3 w-3 ml-1" />}
            </Button>
          )}

          {onReset && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 px-2"
              onClick={onReset}
              title="Reset code template"
            >
              <RotateCcw className="h-3 w-3 mr-1" /> Reset
            </Button>
          )}
        </div>

        {/* Screen Share & AI Guidance */}
        <div className="flex items-center gap-2">
          {!screenShareActive ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs border-blue-500/40 text-blue-300 hover:bg-blue-950/40"
              onClick={onStartScreenShare}
            >
              <MonitorUp className="h-3.5 w-3.5 mr-1 text-blue-400" />
              Share Screen
            </Button>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                Screen Shared
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs border-emerald-600 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/50"
                onClick={onAnalyzeScreen}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Sparkles className="h-3 w-3 mr-1 text-emerald-400" />
                )}
                AI Screen Analysis
              </Button>
            </div>
          )}

          {/* Run Code Button */}
          <Button
            size="sm"
            className="h-7 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
            onClick={onRun}
            disabled={isRunning}
          >
            {isRunning ? (
              <Loader2 className="h-3 w-3 animate-spin mr-1" />
            ) : (
              <Play className="h-3 w-3 mr-1 fill-current" />
            )}
            Run Code
          </Button>

          {/* Submit Solution Button */}
          {onSubmit && (
            <Button
              size="sm"
              className="h-7 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
              onClick={onSubmit}
              disabled={isRunning}
            >
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Submit
            </Button>
          )}
        </div>
      </div>

      {/* ── Main Split Workspace: Problem Panel (always visible while coding!) + Editor/Console ── */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* ── Collapsible Problem Statement Pane ── */}
        {activeQuestion && showProblemPane && (
          <aside className="lg:w-[340px] xl:w-[380px] shrink-0 max-h-[38%] lg:max-h-full overflow-y-auto bg-slate-900/75 border-b lg:border-b-0 lg:border-r border-slate-800 p-4 space-y-3 select-text">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Question {questionIndex + 1} of {totalQuestions}
                </span>
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase font-semibold ${
                    activeQuestion.difficulty === "easy"
                      ? "bg-emerald-950/80 text-emerald-400 border-emerald-800/60"
                      : activeQuestion.difficulty === "hard"
                      ? "bg-rose-950/80 text-rose-400 border-rose-800/60"
                      : "bg-amber-950/80 text-amber-400 border-amber-800/60"
                  }`}
                >
                  {activeQuestion.difficulty || "medium"}
                </Badge>
                <Badge variant="secondary" className="text-[10px] bg-slate-800 text-slate-300 border-slate-700 capitalize">
                  {activeQuestion.section.replace("_", " ")}
                </Badge>
              </div>
            </div>

            <h3 className="text-sm font-bold text-white leading-snug">{activeQuestion.title}</h3>

            <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
              {activeQuestion.displayText}
            </div>

            {activeQuestion.examples && activeQuestion.examples.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Examples
                </span>
                {activeQuestion.examples.map((ex, i) => (
                  <div key={i} className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 text-[11px] font-mono space-y-1">
                    <div>
                      <span className="text-slate-400">Input: </span>
                      <span className="text-blue-300">{ex.input}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Output: </span>
                      <span className="text-emerald-300">{ex.output}</span>
                    </div>
                    {ex.explanation && (
                      <div className="font-sans text-slate-400 pt-0.5">{ex.explanation}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeQuestion.constraints && activeQuestion.constraints.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Constraints
                </span>
                <ul className="space-y-1 text-[11px] text-slate-300 list-disc list-inside">
                  {activeQuestion.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeQuestion.schema && (
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Database Schema
                </span>
                <pre className="text-[11px] font-mono text-emerald-400 whitespace-pre-wrap">{activeQuestion.schema}</pre>
              </div>
            )}

            {activeQuestion.hints && activeQuestion.hints.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <button
                  onClick={() => setShowHints((v) => !v)}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400 hover:text-amber-300"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {showHints ? "Hide Hints" : `Show Hints (${activeQuestion.hints.length})`}
                </button>
                {showHints && (
                  <ul className="space-y-1.5 text-[11px] text-amber-100/90 bg-amber-950/25 border border-amber-800/40 rounded-lg p-2.5 list-disc list-inside">
                    {activeQuestion.hints.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              {onAskHint && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px] text-amber-400 hover:text-amber-300 hover:bg-amber-950/30 px-2"
                  onClick={() => onAskHint(activeQuestion)}
                >
                  <HelpCircle className="h-3 w-3 mr-1" /> Ask AI Hint
                </Button>
              )}
              {onNextQuestion && questionIndex < totalQuestions - 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-blue-500/40 text-blue-300 hover:bg-blue-950/40 ml-auto"
                  onClick={onNextQuestion}
                >
                  Next Problem <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              )}
            </div>
          </aside>
        )}

        {/* ── Editor + Output Panel ── */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#1e1e1e]">
          {/* Monaco Editor Pane */}
          <div className="flex-1 min-h-[180px]">
            <MonacoEditor
              height="100%"
              language={MONACO_LANG[language] || "javascript"}
              theme="vs-dark"
              value={value}
              onChange={(v) => onChange(v ?? "")}
              onMount={handleMount}
              options={{
                readOnly,
                copyWithSyntaxHighlighting: false,
                dragAndDrop: false,
                minimap: { enabled: true },
              }}
            />
          </div>

          {/* ── Bottom Interactive Console & SQL Table Viewer ── */}
          <div className="h-48 md:h-56 bg-[#0a0d14] border-t border-slate-800 flex flex-col shrink-0">
          {/* Console Tabs */}
          <div className="flex items-center justify-between border-b border-slate-800/80 px-3 bg-slate-900/60">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveConsoleTab("terminal")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-all ${
                  activeConsoleTab === "terminal"
                    ? "border-primary text-white bg-slate-800/50"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Console Output</span>
                {codeStatus === "success" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
                {codeStatus === "error" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                )}
              </button>

              {isSql && (
                <button
                  onClick={() => setActiveConsoleTab("table")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-all ${
                    activeConsoleTab === "table"
                      ? "border-primary text-white bg-slate-800/50"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  <span>SQL Results Table</span>
                  {tableData && tableData.values && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0 bg-blue-950/60 text-blue-300 border-blue-800">
                      {tableData.rowCount} rows
                    </Badge>
                  )}
                </button>
              )}

              {activeQuestion && (
                <button
                  onClick={() => setActiveConsoleTab("problem")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-all ${
                    activeConsoleTab === "problem"
                      ? "border-primary text-white bg-slate-800/50"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Problem Spec</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs">
              {codeStatus === "success" && (
                <span className="text-emerald-400 text-[11px] flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Program Finished (0)
                </span>
              )}
              {codeStatus === "error" && (
                <span className="text-rose-400 text-[11px] flex items-center gap-1">
                  <XCircle className="h-3.5 w-3.5" /> Execution Error
                </span>
              )}
            </div>
          </div>

          {/* Console Tab Content */}
          <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-slate-300">
            {activeConsoleTab === "terminal" && (
              <pre className="whitespace-pre-wrap leading-relaxed select-text">
                {output}
              </pre>
            )}

            {activeConsoleTab === "table" && (
              <div className="overflow-x-auto">
                {tableData && tableData.columns.length > 0 ? (
                  <table className="w-full text-left border-collapse border border-slate-800">
                    <thead>
                      <tr className="bg-slate-900 border-b border-slate-800">
                        {tableData.columns.map((col, idx) => (
                          <th key={idx} className="p-2 text-slate-300 font-semibold border-r border-slate-800">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tableData.values.map((row, rIdx) => (
                        <tr key={rIdx} className="border-b border-slate-800/60 hover:bg-slate-900/40">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="p-2 border-r border-slate-800/60 text-slate-200">
                              {cell === null ? (
                                <span className="text-slate-500 italic">NULL</span>
                              ) : (
                                String(cell)
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="text-slate-400 p-4 text-center">
                    Run your SQL query to view output table and rows here.
                  </div>
                )}
              </div>
            )}

            {activeConsoleTab === "problem" && activeQuestion && (
              <div className="space-y-3 font-sans">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-white">{activeQuestion.title}</h4>
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {activeQuestion.section}
                  </Badge>
                </div>
                <div className="text-slate-300 text-xs whitespace-pre-wrap leading-relaxed">
                  {activeQuestion.displayText}
                </div>
                {activeQuestion.schema && (
                  <div className="p-2.5 rounded bg-slate-900 border border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Available Database Tables
                    </span>
                    <pre className="text-[11px] font-mono text-emerald-400">{activeQuestion.schema}</pre>
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
