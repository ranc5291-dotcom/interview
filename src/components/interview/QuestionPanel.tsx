"use client";

import {
  CheckCircle2,
  Circle,
  Lock,
  Sparkles,
  Database,
  Code2,
  Layers,
  HelpCircle,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { PlannedQuestion } from "@/lib/interview/question-bank";
import {
  QUESTION_STAGE_SEQUENCE,
  getStageLabel,
  inferQuestionStage,
  type QuestionStage,
} from "@/lib/interview/knowledge-types";

type Props = {
  plan: PlannedQuestion[];
  currentIndex: number;
  solvedIds: string[];
  onSelectQuestion?: (index: number) => void;
  onAskHint?: (question: PlannedQuestion) => void;
};

function stageOf(q: PlannedQuestion): QuestionStage {
  return (q.stage ?? inferQuestionStage(q)) as QuestionStage;
}

const STAGE_ICONS: Record<QuestionStage, LucideIcon> = {
  introduction: MessageSquareText,
  technical: Sparkles,
  coding: Code2,
  system_design: Layers,
};

const SECTION_ICONS: Record<string, LucideIcon> = {
  sql: Database,
  python: Code2,
  c: Code2,
  cpp: Code2,
  java: Code2,
  javascript: Code2,
  typescript: Code2,
  react: Code2,
  nodejs: Code2,
  golang: Code2,
  dsa: Code2,
  system_design: Layers,
  behavioral: Sparkles,
};

export function QuestionPanel({
  plan,
  currentIndex,
  solvedIds,
  onSelectQuestion,
  onAskHint,
}: Props) {
  if (!plan || !plan.length) return null;

  // IMPORTANT: no fallback to plan[0] — when the plan is finished (conclusion/done)
  // there is deliberately no active question.
  const active = currentIndex >= 0 && currentIndex < plan.length ? plan[currentIndex] : null;
  const isCurrentSolved = active ? solvedIds.includes(active.id) : false;
  const totalQuestions = plan.length;
  const completedCount = Math.max(
    solvedIds.filter((id) => plan.some((q) => q.id === id)).length,
    Math.min(currentIndex, totalQuestions)
  );
  const planFinished = currentIndex >= totalQuestions;

  const activeStage: QuestionStage | null = active
    ? stageOf(active)
    : planFinished
      ? null
      : stageOf(plan[Math.max(0, currentIndex)]);

  const ActiveIcon = active ? SECTION_ICONS[active.section] || STAGE_ICONS[stageOf(active)] : MessageSquareText;

  const difficultyColors = active
    ? {
        easy: "bg-emerald-950/80 text-emerald-400 border-emerald-800/60",
        medium: "bg-amber-950/80 text-amber-400 border-amber-800/60",
        hard: "bg-rose-950/80 text-rose-400 border-rose-800/60",
      }[active.difficulty || "medium"]
    : "";

  return (
    <div className="w-full flex flex-col space-y-3 bg-slate-900/60 rounded-xl p-3 border border-slate-800 text-slate-100">
      {/* ── Header: Progress ── */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Interview Roadmap
        </span>
        <span className="text-[11px] font-mono text-slate-400">
          {completedCount}/{totalQuestions} Completed
        </span>
      </div>

      {/* ── Active Question Card (current planned question only) ── */}
      {active ? (
        <div className="rounded-lg border border-blue-500/40 bg-blue-950/20 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className="text-[10px] uppercase font-semibold bg-blue-950/70 text-blue-300 border-blue-800/70">
                Step {QUESTION_STAGE_SEQUENCE.indexOf(stageOf(active)) + 1}: {getStageLabel(stageOf(active))}
              </Badge>
              <Badge variant="outline" className={`text-[10px] uppercase font-semibold ${difficultyColors}`}>
                {active.difficulty || "medium"}
              </Badge>
              <Badge variant="secondary" className="text-[10px] bg-slate-800 text-slate-300 border-slate-700 capitalize flex items-center gap-1">
                <ActiveIcon className="h-3 w-3" />
                {active.section.replace("_", " ")}
              </Badge>
              {isCurrentSolved && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-950/80 text-emerald-400 border-emerald-800">
                  Solved ✓
                </Badge>
              )}
            </div>

            {onAskHint && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[11px] text-amber-400 hover:text-amber-300 hover:bg-amber-950/30 px-2"
                onClick={() => onAskHint(active)}
              >
                <HelpCircle className="h-3 w-3 mr-1" /> Hint
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white tracking-tight">{active.title}</h3>
            <span className="text-[10px] font-mono text-slate-400 shrink-0">
              Question {currentIndex + 1} of {totalQuestions}
            </span>
          </div>

          <div className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto pr-1">
            {active.displayText}
          </div>

          {active.constraints && active.constraints.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">Constraints: </span>
              {active.constraints.join(" · ")}
            </div>
          )}

          <div className="pt-2 border-t border-slate-800/80 text-[10px] text-slate-400">
            {active.type === "coding" || active.type === "sql"
              ? "Write, run and submit your code in the workspace — the interviewer grades it live."
              : "Answer in the conversation — the interviewer will follow up, then move to the next step."}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-1">
          <h3 className="text-sm font-bold text-emerald-300">All planned questions complete</h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            The session is in the final conclusion. Share any last questions or thoughts in the chat, and the interviewer will wrap up.
          </p>
        </div>
      )}

      {/* ── Stage-Grouped (locked) Sequence ── */}
      <div className="space-y-2">
        <span className="text-[10px] uppercase text-slate-500 font-semibold tracking-wider">
          Fixed 5-stage flow
        </span>
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {QUESTION_STAGE_SEQUENCE.map((stage, stageIdx) => {
            const entries = plan
              .map((q, idx) => ({ q, idx }))
              .filter(({ q }) => stageOf(q) === stage);
            if (!entries.length) return null;

            const StageIcon = STAGE_ICONS[stage];
            const isActiveStage = activeStage === stage;
            const allDone = entries.every(({ q, idx }) => idx < currentIndex || solvedIds.includes(q.id));

            return (
              <div
                key={stage}
                className={`rounded-lg border p-1.5 ${
                  isActiveStage
                    ? "border-blue-500/50 bg-blue-950/20"
                    : allDone
                      ? "border-emerald-800/40 bg-emerald-950/10"
                      : "border-slate-800 bg-slate-900/40"
                }`}
              >
                <div className="flex items-center justify-between px-1.5 py-1">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                      isActiveStage ? "text-blue-300" : allDone ? "text-emerald-400" : "text-slate-500"
                    }`}
                  >
                    <StageIcon className="h-3 w-3" />
                    {stageIdx + 1}. {getStageLabel(stage)}
                  </span>
                  {isActiveStage ? (
                    <span className="text-[9px] font-semibold uppercase text-blue-400">In progress</span>
                  ) : allDone ? (
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Lock className="h-3 w-3 text-slate-600" />
                  )}
                </div>

                <div className="space-y-1">
                  {entries.map(({ q, idx }) => {
                    const isSolved =
                      solvedIds.includes(q.id) || idx < currentIndex || planFinished;
                    const isCurrent = idx === currentIndex;
                    const isLocked = !isCurrent && !isSolved;

                    return (
                      <button
                        key={q.id}
                        type="button"
                        disabled={!isCurrent || !onSelectQuestion}
                        onClick={() => {
                          if (isCurrent) onSelectQuestion?.(idx);
                        }}
                        title={
                          isCurrent
                            ? "Current question"
                            : isLocked
                              ? "This stage is locked until the current question is finished"
                              : q.title
                        }
                        className={`w-full flex items-center justify-between gap-2 text-left text-xs rounded-md px-2 py-1.5 border transition-all ${
                          isCurrent
                            ? "border-blue-500/80 bg-blue-950/40 text-white font-medium shadow-sm cursor-default"
                            : isSolved
                              ? "border-emerald-800/40 bg-emerald-950/20 text-emerald-300/90"
                              : "border-slate-800/70 bg-slate-900/30 text-slate-500 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isSolved && !isCurrent ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : isLocked ? (
                            <Lock className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                          )}
                          <span className="truncate">
                            {idx + 1}. {q.title}
                          </span>
                        </div>

                        <Badge
                          variant="outline"
                          className="text-[9px] px-1 py-0 border-slate-700 uppercase shrink-0 hidden xl:inline-flex"
                        >
                          {q.section}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
