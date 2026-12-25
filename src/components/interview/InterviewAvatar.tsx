"use client";

import Image from "next/image";
import { Loader2, Volume2, Mic, Sparkles, CheckCircle2 } from "lucide-react";

export type AvatarState = "idle" | "thinking" | "speaking" | "listening";

type Props = {
  state: AvatarState;
  name?: string;
  title?: string;
  compact?: boolean;
  onMaximize?: () => void;
};

export function InterviewAvatar({
  state,
  name = "Sarah Jenkins",
  title = "Staff Technical Interviewer",
  compact = false,
}: Props) {
  return (
    <div className={`flex flex-col items-center select-none ${compact ? "scale-90" : "w-full max-w-[280px]"}`}>
      {/* ── Main Avatar Video Frame ── */}
      <div
        className={`relative rounded-2xl overflow-hidden border-2 transition-all duration-300 shadow-2xl bg-slate-900 group ${
          compact ? "h-32 w-32" : "h-64 w-full aspect-square"
        } ${
          state === "speaking"
            ? "border-blue-500 shadow-blue-500/25 ring-4 ring-blue-500/20"
            : state === "listening"
            ? "border-emerald-500 shadow-emerald-500/25 ring-4 ring-emerald-500/20"
            : state === "thinking"
            ? "border-amber-400 shadow-amber-400/25 ring-4 ring-amber-400/20"
            : "border-slate-800 shadow-black/60"
        }`}
      >
        {/* Photorealistic Portrait */}
        <div className="absolute inset-0">
          <Image
            src="/avatars/interviewer.jpg"
            alt={name}
            fill
            sizes={compact ? "128px" : "280px"}
            className={`object-cover object-center transition-transform duration-700 ${
              state === "speaking" ? "scale-105" : "scale-100"
            }`}
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
        </div>

        {/* Dynamic Speaking Aura Overlay */}
        {state === "speaking" && (
          <div className="absolute inset-0 bg-blue-500/10 mix-blend-screen animate-pulse pointer-events-none" />
        )}

        {/* Dynamic Listening Pulse Overlay */}
        {state === "listening" && (
          <div className="absolute inset-0 bg-emerald-500/10 mix-blend-screen pointer-events-none" />
        )}

        {/* Dynamic Thinking Scan Line */}
        {state === "thinking" && (
          <div className="absolute inset-x-0 top-0 h-1 bg-amber-400 shadow-[0_0_12px_#fbbf24] animate-bounce pointer-events-none opacity-80" />
        )}

        {/* Top Badges */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between z-10">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur border border-slate-700/60 text-[10px] text-slate-300 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
            <span>AI CLONE</span>
          </div>

          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur border border-slate-700/60 text-[10px]">
            {state === "speaking" ? (
              <span className="text-blue-400 flex items-center gap-1 font-semibold">
                <Volume2 className="h-3 w-3 animate-pulse" />
                Speaking
              </span>
            ) : state === "listening" ? (
              <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                <Mic className="h-3 w-3 animate-bounce" />
                Listening
              </span>
            ) : state === "thinking" ? (
              <span className="text-amber-400 flex items-center gap-1 font-semibold">
                <Loader2 className="h-3 w-3 animate-spin" />
                Thinking
              </span>
            ) : (
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-slate-400" />
                Ready
              </span>
            )}
          </div>
        </div>

        {/* Bottom Audio Wave Equalizer & Name */}
        <div className="absolute bottom-2 inset-x-2 flex items-end justify-between z-10">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-white tracking-wide drop-shadow-md">
              {name}
            </span>
            {!compact && (
              <span className="text-[10px] text-slate-300 drop-shadow-sm font-medium">
                {title}
              </span>
            )}
          </div>

          {/* Equalizer Bars */}
          <div className="flex items-end gap-1 h-5 px-1.5 py-1 rounded bg-slate-950/70 backdrop-blur border border-slate-800">
            {[14, 20, 10, 18, 8].map((baseHeight, i) => (
              <span
                key={i}
                className={`w-0.5 rounded-full transition-all duration-150 ${
                  state === "speaking"
                    ? "bg-blue-400 animate-pulse"
                    : state === "listening"
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-slate-600 h-1 opacity-50"
                }`}
                style={{
                  height: state === "speaking" ? `${baseHeight}px` : state === "listening" ? "8px" : "3px",
                  animationDelay: `${i * 120}ms`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Spoken Status Subtitle */}
      {!compact && (
        <div className="mt-3 flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400">
          <Sparkles className="h-3 w-3 text-primary shrink-0" />
          <span>
            {state === "speaking"
              ? "Interviewer is asking a question..."
              : state === "listening"
              ? "Listening to your answer — speak clearly"
              : state === "thinking"
              ? "Evaluating response & preparing next question"
              : "Waiting for your input or next action"}
          </span>
        </div>
      )}
    </div>
  );
}
