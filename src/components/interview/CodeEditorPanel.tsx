"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  Code2,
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
import {
  formatCodingDisplayTextForLanguage,
  type PlannedQuestion,
} from "@/lib/interview/question-bank";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex flex-1 items-center justify-center text-[#c9b49b] text-sm bg-[#17120d]">
      <Loader2 className="h-5 w-5 animate-spin mr-2 text-amber-400" />
      Loading coding workspace...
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

const LANGUAGE_OPTIONS: { value: string; label: string }[] = [
  { value: "javascript", label: "JavaScript / Node.js" },
  { value: "python", label: "Python 3" },
  { value: "sql", label: "SQL (SQLite / Relational)" },
  { value: "c", label: "C (GCC)" },
  { value: "cpp", label: "C++ (GCC)" },
  { value: "typescript", label: "TypeScript" },
  { value: "java", label: "Java" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "csharp", label: "C#" },
];

const FORGE_THEME = "veyrivo-forge";

export type ExecutionMeta = {
  language?: string;
  runtime?: string;
  exitCode?: number | null;
  timedOut?: boolean;
  durationMs?: number;
  executionMode?: string;
} | null;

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
  executionMeta?: ExecutionMeta;
  tableData?: { columns: string[]; values: unknown[][]; rowCount: number } | null;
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
  executionMeta,
  tableData,
  screenShareActive,
  onStartScreenShare,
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

  const rootRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof import("monaco-editor") | null>(null);
  const warningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSql = language === "sql";
  const languageLabel = LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? language;
  const questionDisplayText = activeQuestion
    ? formatCodingDisplayTextForLanguage(activeQuestion.displayText || activeQuestion.prompt, language)
    : "";

  const showClipboardWarning = useCallback((action: string) => {
    setClipboardWarning(
      `Proctoring active: ${action} is disabled in the interview sandbox. Type your code manually.`
    );
    if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
    warningTimeoutRef.current = setTimeout(() => setClipboardWarning(null), 4500);
  }, []);

  // ── Proctoring: aggressively block copy / cut / paste / drag-drop / shortcuts ──
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const action =
        e.type === "paste"
          ? "Pasting"
          : e.type === "copy"
          ? "Copying"
          : e.type === "cut"
          ? "Cutting"
          : e.type === "contextmenu"
          ? "Right-click menu"
          : e.type === "auxclick"
          ? "Middle-click paste"
          : "Drag & drop";
      showClipboardWarning(action);
    };

    const blockKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const isInsertKey = e.key === "Insert" || key === "insert";

      const isCopy = mod && key === "c";
      const isCut = mod && key === "x";
      const isPaste = mod && key === "v";
      const isSelectAll = mod && key === "a";
      const isShiftInsert = e.shiftKey && isInsertKey; // paste
      const isCtrlInsert = e.ctrlKey && isInsertKey; // copy

      if (!isCopy && !isCut && !isPaste && !isSelectAll && !isShiftInsert && !isCtrlInsert) {
        return;
      }

      const target = e.target as Node | null;
      const focusedInside = Boolean(
        (target && root.contains(target)) ||
          (document.activeElement && root.contains(document.activeElement))
      );
      if (!focusedInside) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      showClipboardWarning(
        isPaste || isShiftInsert
          ? "Pasting"
          : isCopy || isCtrlInsert
          ? "Copying"
          : isCut
          ? "Cutting"
          : "Select All"
      );
    };

    const blockedEvents = ["copy", "cut", "paste", "dragstart", "drop", "contextmenu", "auxclick"];
    blockedEvents.forEach((evt) => root.addEventListener(evt, blockEvent, true));
    window.addEventListener("keydown", blockKeyDown, true);

    return () => {
      blockedEvents.forEach((evt) => root.removeEventListener(evt, blockEvent, true));
      window.removeEventListener("keydown", blockKeyDown, true);
      if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
    };
  }, [showClipboardWarning]);

  // Keep Monaco's syntax mode, indentation and read-only options in sync with the selected language.
  useEffect(() => {
    editorRef.current?.updateOptions({
      tabSize: language === "python" ? 4 : 2,
      readOnly,
    });
    const model = editorRef.current?.getModel();
    if (monacoRef.current && model) {
      monacoRef.current.editor.setModelLanguage(model, MONACO_LANG[language] || "javascript");
    }
  }, [language, readOnly]);

  const handleMount = (ed: editor.IStandaloneCodeEditor, monaco: typeof import("monaco-editor")) => {
    editorRef.current = ed;
    monacoRef.current = monaco;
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
      contextmenu: false,
      dragAndDrop: false,
      copyWithSyntaxHighlighting: false,
      readOnly,
    });
    monaco.editor.setTheme(FORGE_THEME);

    // Override Monaco's built-in clipboard keybindings as a second layer of defense
    const block = (label: string) => () => {
      showClipboardWarning(label);
      return null;
    };
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, block("Pasting"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, block("Copying"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, block("Cutting"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA, block("Select All"));
    ed.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, block("Pasting"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Insert, block("Copying"));

    const dom = ed.getDomNode();
    if (dom) {
      const blockDomClipboard = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        showClipboardWarning(e.type === "paste" ? "Pasting" : e.type === "copy" ? "Copying" : "Cutting");
      };
      dom.addEventListener("copy", blockDomClipboard, true);
      dom.addEventListener("cut", blockDomClipboard, true);
      dom.addEventListener("paste", blockDomClipboard, true);
      dom.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        showClipboardWarning("Right-click menu");
      }, true);
    }
  };

  const handleBeforeMount = (monaco: typeof import("monaco-editor")) => {
    monaco.editor.defineTheme(FORGE_THEME, {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "8a7661", fontStyle: "italic" },
        { token: "keyword", foreground: "ff9d5c" },
        { token: "keyword.control", foreground: "ff9d5c" },
        { token: "string", foreground: "b8d48a" },
        { token: "number", foreground: "ffc857" },
        { token: "type", foreground: "ffd28a" },
        { token: "type.identifier", foreground: "ffd28a" },
        { token: "identifier", foreground: "f4e7d3" },
        { token: "function", foreground: "ffcf7a" },
        { token: "operator", foreground: "e8a87c" },
        { token: "delimiter", foreground: "c9b49b" },
        { token: "tag", foreground: "ff8c69" },
        { token: "attribute.name", foreground: "ffd28a" },
        { token: "variable", foreground: "f4e7d3" },
        { token: "constant", foreground: "f7a072" },
      ],
      colors: {
        "editor.background": "#17120d",
        "editor.foreground": "#f4e7d3",
        "editorLineNumber.foreground": "#6f5a45",
        "editorLineNumber.activeForeground": "#ffb74d",
        "editorCursor.foreground": "#ffb74d",
        "editor.selectionBackground": "#6b4a2a99",
        "editor.inactiveSelectionBackground": "#4a352455",
        "editor.lineHighlightBackground": "#241b13",
        "editorIndentGuide.background1": "#33261a",
        "editorIndentGuide.activeBackground1": "#7a5730",
        "editorWidget.background": "#1f1710",
        "editorWidget.border": "#5b4128",
        "editorSuggestWidget.background": "#1f1710",
        "editorSuggestWidget.selectedBackground": "#3a2a1b",
        "scrollbarSlider.background": "#5b412866",
        "scrollbarSlider.hoverBackground": "#8a5a2b99",
      },
    });
  };

  const exitLabel =
    executionMeta && typeof executionMeta.exitCode === "number"
      ? `exit ${executionMeta.exitCode}`
      : executionMeta?.timedOut
      ? "timed out"
      : null;

  return (
    <div
      ref={rootRef}
      className="flex-1 flex flex-col h-full bg-[#16110c] font-sans text-sm text-[#f4e7d3] overflow-hidden min-h-0 select-none"
    >
      {/* ── Proctoring Warning Toast ── */}
      {clipboardWarning && (
        <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border-b border-amber-500/30 text-amber-300 text-xs animate-in fade-in duration-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="font-medium">{clipboardWarning}</span>
        </div>
      )}

      {/* ── Top Toolbar: Language Selector, Screen Sharing, & Actions ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[#4a3524] bg-[#211810]/95 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-1">
              <Code2 className="h-3 w-3" />
              Coding Workspace
            </span>
            <FileCode className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-semibold text-[#d8c3a5] hidden sm:inline">Language:</span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              disabled={activeQuestion?.type === "sql"}
              className="bg-[#2b1f15] text-[#ffe2b8] text-xs font-medium border border-[#5b4128] rounded-md px-2.5 py-1 outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer hover:border-[#8a5a2b] transition-colors disabled:cursor-not-allowed disabled:opacity-70"
              title={
                activeQuestion?.type === "sql"
                  ? "This question is a SQL task and always runs on the SQL engine"
                  : "Select the language used to run your code"
              }
            >
              {LANGUAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <span
              className="hidden md:inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-full px-2 py-0.5"
              title="Copy, cut, paste, drag-drop and right-click are disabled in the interview sandbox"
            >
              <ShieldAlert className="h-3 w-3" />
              Clipboard Locked
            </span>
          </div>

          {activeQuestion && (
            <Button
              variant="outline"
              size="sm"
              className={`h-7 text-xs px-2.5 ${
                showProblemPane
                  ? "border-amber-500/50 bg-amber-950/40 text-amber-300 hover:bg-amber-950/60"
                  : "border-[#5b4128] text-[#d8c3a5] hover:bg-[#2b1f15]"
              }`}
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
              className="h-7 text-xs text-[#c9b49b] hover:text-[#ffe2b8] hover:bg-[#2b1f15] px-2"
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
              className="h-7 text-xs border-amber-600/50 text-amber-200 hover:bg-amber-950/40"
              onClick={onStartScreenShare}
            >
              <MonitorUp className="h-3.5 w-3.5 mr-1 text-amber-300" />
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
            className="h-7 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-[#1a1208] shadow-sm"
            onClick={onRun}
            disabled={isRunning}
            title={`Run your ${languageLabel} code`}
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
              className="h-7 text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white shadow-sm"
              onClick={onSubmit}
              disabled={isRunning}
              title="Submit your code to ZenNat for review and follow-up questions"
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
          <aside className="lg:w-[340px] xl:w-[380px] shrink-0 max-h-[38%] lg:max-h-full overflow-y-auto bg-[#1d1610] border-b lg:border-b-0 lg:border-r border-[#4a3524] p-4 space-y-3 select-text">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#c9b49b]">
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
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-950/60 text-amber-200 border-amber-700/60 capitalize"
                >
                  {languageLabel}
                </Badge>
              </div>
            </div>

            <h3 className="text-sm font-bold text-[#fff4e2] leading-snug">{activeQuestion.title}</h3>

            <div className="text-xs text-[#f0e2cd] whitespace-pre-wrap leading-relaxed">
              {questionDisplayText}
            </div>

            {activeQuestion.examples && activeQuestion.examples.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#3c2b1d]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#c9b49b] block">
                  Examples
                </span>
                {activeQuestion.examples.map((ex, i) => (
                  <div key={i} className="rounded-lg bg-[#120e0a] border border-[#3c2b1d] p-2.5 text-[11px] font-mono space-y-1">
                    <div>
                      <span className="text-[#c9b49b]">Input: </span>
                      <span className="text-amber-200">{ex.input}</span>
                    </div>
                    <div>
                      <span className="text-[#c9b49b]">Output: </span>
                      <span className="text-emerald-300">{ex.output}</span>
                    </div>
                    {ex.explanation && (
                      <div className="font-sans text-[#c9b49b] pt-0.5">{ex.explanation}</div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeQuestion.constraints && activeQuestion.constraints.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#3c2b1d]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#c9b49b] block">
                  Constraints
                </span>
                <ul className="space-y-1 text-[11px] text-[#e8d8c2] list-disc list-inside">
                  {activeQuestion.constraints.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeQuestion.schema && (
              <div className="p-2.5 rounded-lg bg-[#120e0a] border border-[#3c2b1d]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#c9b49b] block mb-1">
                  Database Schema
                </span>
                <pre className="text-[11px] font-mono text-emerald-400 whitespace-pre-wrap">{activeQuestion.schema}</pre>
              </div>
            )}

            {activeQuestion.hints && activeQuestion.hints.length > 0 && (
              <div className="pt-2 border-t border-[#3c2b1d] space-y-2">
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

            <div className="pt-2 border-t border-[#3c2b1d] flex items-center justify-between gap-2">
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
                  className="h-7 text-[11px] border-amber-500/40 text-amber-300 hover:bg-amber-950/40 ml-auto"
                  onClick={onNextQuestion}
                >
                  Next Problem <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              )}
            </div>
          </aside>
        )}

        {/* ── Editor + Output Panel ── */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#17120d]">
          {/* Monaco Editor Pane */}
          <div className="flex-1 min-h-[180px]">
            <MonacoEditor
              height="100%"
              language={MONACO_LANG[language] || "javascript"}
              theme={FORGE_THEME}
              beforeMount={handleBeforeMount}
              value={value}
              onChange={(v) => onChange(v ?? "")}
              onMount={handleMount}
              options={{
                readOnly,
                copyWithSyntaxHighlighting: false,
                dragAndDrop: false,
                contextmenu: false,
                minimap: { enabled: true },
              }}
            />
          </div>

          {/* ── Bottom Interactive Console & SQL Table Viewer ── */}
          <div className="h-48 md:h-56 bg-[#0f0b08] border-t border-[#4a3524] flex flex-col shrink-0">
            {/* Console Tabs */}
            <div className="flex items-center justify-between border-b border-[#3c2b1d] px-3 bg-[#1b140e]">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setActiveConsoleTab("terminal")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-all ${
                    activeConsoleTab === "terminal"
                      ? "border-amber-400 text-amber-200 bg-amber-500/10"
                      : "border-transparent text-[#b8a48b] hover:text-[#f4e7d3]"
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
                        ? "border-amber-400 text-amber-200 bg-amber-500/10"
                        : "border-transparent text-[#b8a48b] hover:text-[#f4e7d3]"
                    }`}
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                    <span>SQL Results Table</span>
                    {tableData && tableData.values && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 bg-amber-950/60 text-amber-200 border-amber-700">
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
                        ? "border-amber-400 text-amber-200 bg-amber-500/10"
                        : "border-transparent text-[#b8a48b] hover:text-[#f4e7d3]"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Problem Spec</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                {executionMeta && (
                  <span
                    className="text-[10px] text-[#a9927a] hidden md:inline truncate max-w-[260px]"
                    title={executionMeta.runtime || executionMeta.language || ""}
                  >
                    {executionMeta.runtime || executionMeta.language}
                    {executionMeta.durationMs !== undefined ? ` · ${executionMeta.durationMs}ms` : ""}
                  </span>
                )}
                {codeStatus === "success" && (
                  <span className="text-emerald-400 text-[11px] flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Program finished ({exitLabel || "exit 0"})
                  </span>
                )}
                {codeStatus === "error" && (
                  <span className="text-rose-400 text-[11px] flex items-center gap-1">
                    <XCircle className="h-3.5 w-3.5" /> {executionMeta?.timedOut ? "Timed out" : "Execution error"}
                    {executionMeta && typeof executionMeta.exitCode === "number" && executionMeta.exitCode !== 0
                      ? ` (${exitLabel})`
                      : ""}
                  </span>
                )}
              </div>
            </div>

            {/* Console Tab Content */}
            <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-[#eadcc8]">
              {activeConsoleTab === "terminal" && (
                <pre className="whitespace-pre-wrap leading-relaxed select-text">
                  {output}
                </pre>
              )}

              {activeConsoleTab === "table" && (
                <div className="overflow-x-auto">
                  {tableData && tableData.columns.length > 0 ? (
                    <table className="w-full text-left border-collapse border border-[#3c2b1d]">
                      <thead>
                        <tr className="bg-[#1b140e] border-b border-[#3c2b1d]">
                          {tableData.columns.map((col, idx) => (
                            <th key={idx} className="p-2 text-amber-200 font-semibold border-r border-[#3c2b1d]">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tableData.values.map((row, rIdx) => (
                          <tr key={rIdx} className="border-b border-[#3c2b1d]/60 hover:bg-[#1b140e]/60">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-2 border-r border-[#3c2b1d]/60 text-[#f0e2cd]">
                                {cell === null ? (
                                  <span className="text-[#8a7661] italic">NULL</span>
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
                    <div className="text-[#b8a48b] p-4 text-center">
                      Run your SQL query to view output table and rows here.
                    </div>
                  )}
                </div>
              )}

              {activeConsoleTab === "problem" && activeQuestion && (
                <div className="space-y-3 font-sans">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm text-[#fff4e2]">{activeQuestion.title}</h4>
                    <Badge variant="outline" className="text-[10px] uppercase bg-amber-950/60 text-amber-200 border-amber-700/60">
                      {languageLabel}
                    </Badge>
                  </div>
                  <div className="text-[#eadcc8] text-xs whitespace-pre-wrap leading-relaxed">
                    {questionDisplayText}
                  </div>
                  {activeQuestion.schema && (
                    <div className="p-2.5 rounded bg-[#1b140e] border border-[#3c2b1d]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#c9b49b] block mb-1">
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
