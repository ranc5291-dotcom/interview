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

const STATUS_META: Record<
  AvatarState,
  { label: string; subtitle: string; frame: string; motion: string }
> = {
  speaking: {
    label: "Speaking",
    subtitle: "Interviewer is asking a question...",
    frame: "border-blue-500 shadow-blue-500/25 ring-4 ring-blue-500/20",
    motion: "avatar-photo-speaking",
  },
  listening: {
    label: "Listening",
    subtitle: "Listening to your answer — speak clearly",
    frame: "border-emerald-500 shadow-emerald-500/25 ring-4 ring-emerald-500/20",
    motion: "avatar-photo-listening",
  },
  thinking: {
    label: "Thinking",
    subtitle: "Evaluating response & preparing next question",
    frame: "border-amber-400 shadow-amber-400/25 ring-4 ring-amber-400/20",
    motion: "avatar-photo-thinking",
  },
  idle: {
    label: "Ready",
    subtitle: "Waiting for your input or next action",
    frame: "border-slate-800 shadow-black/60",
    motion: "avatar-photo-idle",
  },
};

const EQ_BARS = [12, 20, 9, 17, 8];

/**
 * Photorealistic AI interviewer avatar.
 * Uses a real human portrait with subtle live motion (breathing while idle,
 * animated voice bars while speaking, attentive glow while listening, and a
 * dimmed focus state with thinking dots while evaluating).
 */
export function InterviewAvatar({
  state,
  name = "Sarah Jenkins",
  title = "Staff Technical Interviewer",
  compact = false,
}: Props) {
  const meta = STATUS_META[state];
  const isSpeaking = state === "speaking";
  const isListening = state === "listening";

  return (
    <div
      className={`flex flex-col items-center select-none ${
        compact ? "w-32" : "w-full max-w-[280px]"
      }`}
    >
      {/* ── Main Avatar Frame ── */}
      <div
        className={`relative rounded-2xl overflow-hidden border-2 transition-all duration-300 shadow-2xl bg-slate-900 ${
          compact ? "h-32 w-32" : "w-full aspect-square max-h-64"
        } ${meta.frame}`}
      >
        {/* Real human portrait with state-driven motion */}
        <div className={`absolute inset-0 ${meta.motion}`}>
          <Image
            src="/interviewer-sarah.jpg"
            alt={`${name} — AI interviewer (${state})`}
            fill
            priority
            sizes={compact ? "128px" : "320px"}
            className={`object-cover object-center ${
              compact ? "scale-[1.45] origin-[52%_32%]" : ""
            }`}
          />
        </div>

        {/* Thinking dimmer */}
        {state === "thinking" && (
          <div className="pointer-events-none absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]" />
        )}

        {/* Speaking / listening color aura */}
        {isSpeaking && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-blue-900/35 via-transparent to-transparent" />
        )}
        {isListening && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-emerald-900/30 via-transparent to-transparent" />
        )}

        {/* Bottom readability gradient */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between z-10">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur border border-slate-700/60 text-[10px] text-slate-200 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
            <span>{compact ? "SARAH" : "AI INTERVIEWER"}</span>
          </div>

          <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur border border-slate-700/60 text-[10px]">
            {isSpeaking ? (
              <span className="text-blue-400 flex items-center gap-1 font-semibold">
                <Volume2 className="h-3 w-3 animate-pulse" />
                Speaking
              </span>
            ) : isListening ? (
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
              <span className="text-slate-300 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                Ready
              </span>
            )}
          </div>
        </div>

        {/* Thinking dots overlay */}
        {state === "thinking" && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-1.5">
            {[0, 0.18, 0.36].map((delay) => (
              <span
                key={delay}
                className="h-2 w-2 rounded-full bg-amber-300 animate-bounce shadow-lg shadow-amber-500/40"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </div>
        )}

        {/* Bottom Name & Equalizer */}
        <div className="absolute bottom-2 inset-x-2.5 flex items-end justify-between z-10">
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

          <div className="flex items-end gap-1 h-5 px-1.5 py-1 rounded bg-slate-950/70 backdrop-blur border border-slate-800">
            {EQ_BARS.map((baseHeight, i) =>
              isSpeaking || isListening ? (
                <span
                  key={i}
                  className={`w-0.5 rounded-full h-3.5 human-eq-bar ${
                    isSpeaking ? "bg-blue-400" : "bg-emerald-400"
                  }`}
                  style={{ animationDelay: `${i * 110}ms` }}
                />
              ) : (
                <span
                  key={i}
                  className="w-0.5 rounded-full bg-slate-600 h-1 opacity-50"
                  style={{ height: `${Math.max(3, Math.round(baseHeight / 4))}px` }}
                />
              )
            )}
          </div>
        </div>
      </div>

      {/* Spoken Status Subtitle */}
      {!compact && (
        <div className="mt-3 flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400">
          <Sparkles className="h-3 w-3 text-blue-400 shrink-0" />
          <span>{meta.subtitle}</span>
        </div>
      )}
    </div>
  );
}
