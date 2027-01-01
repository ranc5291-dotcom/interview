"use client";

import { useEffect, useState } from "react";
import { Clock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatCodingDisplayTextForLanguage,
  type PlannedQuestion,
} from "@/lib/interview/question-bank";

type Props = {
  question: PlannedQuestion | null;
  until: number;
  language?: string;
  onDismiss: () => void;
};

/**
 * 60-second "understand the problem" phase shown when a coding question starts.
 * The full problem statement is on screen alone; the minute gives the candidate
 * time to read it before implementing.
 */
export function CodingReadOverlay({ question, until, language = "javascript", onDismiss }: Props) {
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)));

  useEffect(() => {
    if (seconds <= 0) {
      onDismiss();
      return;
    }
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(next);
      if (next <= 0) onDismiss();
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);

  if (!question) return null;

  const displayText = formatCodingDisplayTextForLanguage(
    question.displayText || question.prompt,
    question.language || language
  );

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-slate-950/92 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl max-h-full flex flex-col bg-slate-900 border border-slate-700/60 rounded-xl shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            <span>
              Understand the problem{" "}
              <span className="font-mono text-amber-300">{seconds}s</span> — read it through before coding
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={onDismiss} className="h-8 text-[11px] gap-1.5">
            <Play className="h-3 w-3" /> Start coding
          </Button>
        </div>
        <div className="overflow-y-auto p-5">
          <h3 className="text-sm font-bold text-[#fff4e2] leading-snug mb-3">{question.title}</h3>
          <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed font-mono text-[13px]">
            {displayText}
          </div>
          {question.schema && (
            <div className="mt-4 text-xs text-slate-300 whitespace-pre-wrap font-mono bg-slate-950/60 border border-slate-800 rounded p-3">
              {question.schema}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
