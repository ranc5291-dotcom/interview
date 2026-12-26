"use client";

import { CheckCircle2, Circle, Lock, ArrowRight, Sparkles, Database, Code2, Layers, HelpCircle, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { PlannedQuestion } from "@/lib/interview/question-bank";

type Props = {
  plan: PlannedQuestion[];
  currentIndex: number;
  solvedIds: string[];
  onSelectQuestion?: (index: number) => void;
  onNextQuestion?: () => void;
  onAskHint?: (question: PlannedQuestion) => void;
};

export function QuestionPanel({
  plan,
  currentIndex,
  solvedIds,
  onSelectQuestion,
  onNextQuestion,
  onAskHint,
}: Props) {
  if (!plan || !plan.length) return null;

  const active = plan[currentIndex] || plan[0];
  const isCurrentSolved = solvedIds.includes(active.id);
  const totalQuestions = plan.length;
  const solvedCount = solvedIds.length;

  const sectionIcons: Record<string, LucideIcon> = {
    sql: Database,
    python: Code2,
    c: Code2,
    javascript: Code2,
    dsa: Code2,
    system_design: Layers,
    behavioral: Sparkles,
  };

  const IconComponent = sectionIcons[active.section] || Code2;

  const difficultyColors = {
    easy: "bg-emerald-950/80 text-emerald-400 border-emerald-800/60",
    medium: "bg-amber-950/80 text-amber-400 border-amber-800/60",
    hard: "bg-rose-950/80 text-rose-400 border-rose-800/60",
  }[active.difficulty || "medium"];

  return (
    <div className="w-full flex flex-col space-y-3 bg-slate-900/60 rounded-xl p-3 border border-slate-800 text-slate-100">
      {/* ── Header: Problem Progress & Stepper ── */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Interview Question {currentIndex + 1} of {totalQuestions}
          </span>
          {isCurrentSolved && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-950/80 text-emerald-400 border-emerald-800">
              Solved ✓
            </Badge>
          )}
        </div>

        <span className="text-[11px] font-mono text-slate-400">
          {solvedCount}/{totalQuestions} Completed
        </span>
      </div>

      {/* ── Active Problem Card ── */}
      {active && (
        <div className="rounded-lg border border-blue-500/40 bg-blue-950/20 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className={`text-[10px] uppercase font-semibold ${difficultyColors}`}>
                {active.difficulty || "Medium"}
              </Badge>
              <Badge variant="secondary" className="text-[10px] bg-slate-800 text-slate-300 border-slate-700 capitalize flex items-center gap-1">
                <IconComponent className="h-3 w-3" />
                {active.section.replace("_", " ")}
              </Badge>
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

          <h3 className="text-sm font-bold text-white tracking-tight">{active.title}</h3>

          <div className="text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto pr-1">
            {active.displayText}
          </div>

          {active.constraints && active.constraints.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
              <span className="font-semibold text-slate-300">Constraints: </span>
              {active.constraints.join(" · ")}
            </div>
          )}

          {/* Next Problem Navigation Action */}
          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">
              Type or speak your answer. Code in the workspace when ready.
            </span>
            {currentIndex < totalQuestions - 1 && onNextQuestion && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs border-primary/40 hover:bg-primary/20 text-primary-foreground font-medium shrink-0"
                onClick={onNextQuestion}
              >
                Next Problem <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ── Problem Stepper Pills ── */}
      <div className="space-y-1">
        <span className="text-[10px] uppercase text-slate-500 font-semibold tracking-wider">
          Curated Problem Sequence
        </span>
        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
          {plan.map((q, idx) => {
            const isSolved = solvedIds.includes(q.id);
            const isCurrent = idx === currentIndex;
            const isLocked = idx > currentIndex && !isSolved;

            return (
              <button
                key={q.id}
                onClick={() => onSelectQuestion?.(idx)}
                className={`w-full flex items-center justify-between gap-2 text-left text-xs rounded-lg px-2.5 py-1.5 border transition-all ${
                  isCurrent
                    ? "border-blue-500/80 bg-blue-950/40 text-white font-medium shadow-sm"
                    : isSolved
                    ? "border-emerald-800/50 bg-emerald-950/20 text-emerald-300"
                    : "border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  {isSolved ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : isLocked ? (
                    <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                  )}
                  <span className="truncate">{idx + 1}. {q.title}</span>
                </div>

                <Badge variant="outline" className="text-[9px] px-1 py-0 border-slate-700 uppercase shrink-0">
                  {q.section}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
