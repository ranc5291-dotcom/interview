"use client";

import { Check } from "lucide-react";
import { INTERVIEW_STAGES } from "@/lib/interview/knowledge-types";

type Props = {
  /** Current interview phase ("introduction" | "technical" | "coding" | "system_design" | "conclusion" | "done"). */
  phase: string;
};

/**
 * Horizontal 5-step indicator: Introduction -> Technical -> Coding -> System Design -> Conclusion.
 * Purely presentational; the server-side engine owns stage transitions.
 */
export function StageStepper({ phase }: Props) {
  const normalized = phase === "done" ? "conclusion" : phase;
  const currentIdx = INTERVIEW_STAGES.findIndex((s) => s.id === normalized);

  return (
    <nav aria-label="Interview stages" className="shrink-0 border-b border-slate-800/80 bg-slate-900/60 px-3 py-2">
      <ol className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
        {INTERVIEW_STAGES.map((stage, idx) => {
          const done = currentIdx >= 0 && idx < currentIdx;
          const active = idx === currentIdx;

          return (
            <li key={stage.id} className="flex items-center gap-1 sm:gap-2 shrink-0" aria-current={active ? "step" : undefined}>
              <div
                className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] sm:text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-blue-500/70 bg-blue-950/60 text-blue-200"
                    : done
                      ? "border-emerald-800/60 bg-emerald-950/30 text-emerald-300"
                      : "border-slate-800 bg-slate-900/50 text-slate-500"
                }`}
                title={stage.description}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${
                    active
                      ? "bg-blue-500 text-white"
                      : done
                        ? "bg-emerald-600/80 text-white"
                        : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {done ? <Check className="h-2.5 w-2.5" /> : stage.step}
                </span>
                <span className="hidden sm:inline">{stage.label}</span>
                <span className="sm:hidden">{stage.shortLabel}</span>
              </div>
              {idx < INTERVIEW_STAGES.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`h-px w-2 sm:w-4 ${idx < currentIdx ? "bg-emerald-700/70" : "bg-slate-800"}`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
