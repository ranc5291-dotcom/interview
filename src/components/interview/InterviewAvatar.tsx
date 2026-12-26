"use client";

import { useId } from "react";
import { Loader2, Volume2, Mic, Sparkles, CheckCircle2 } from "lucide-react";

export type AvatarState = "idle" | "thinking" | "speaking" | "listening";

type Props = {
  state: AvatarState;
  name?: string;
  title?: string;
  compact?: boolean;
  onMaximize?: () => void;
};

/**
 * Animated 3D-style AI interviewer avatar.
 * Renders a layered, gradient-shaded character that reacts to the live
 * interview state: talking lips + hand gestures while speaking, attentive
 * nodding + listening waves while listening, and a thinking pose with
 * animated dots while evaluating.
 */
export function InterviewAvatar({
  state,
  name = "Sarah Jenkins",
  title = "Staff Technical Interviewer",
  compact = false,
}: Props) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (key: string) => `${key}-${uid}`;
  const ref = (key: string) => `url(#${id(key)})`;

  const stateClass =
    state === "speaking"
      ? "avatar-speak"
      : state === "listening"
      ? "avatar-listen"
      : state === "thinking"
      ? "avatar-think"
      : "avatar-idle";

  return (
    <div
      className={`flex flex-col items-center select-none ${
        compact ? "scale-90" : "w-full max-w-[280px]"
      }`}
    >
      {/* ── Main Avatar Frame ── */}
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
        {/* Animated 3D-style character */}
        <div className={`absolute inset-0 ${stateClass}`}>
          <svg
            viewBox="0 0 320 320"
            className="avatar-svg h-full w-full"
            role="img"
            aria-label={`${name} — AI interviewer ${state}`}
          >
            <defs>
              <radialGradient id={id("bg")} cx="50%" cy="36%" r="78%">
                <stop offset="0%" stopColor="#1e3a5f" />
                <stop offset="55%" stopColor="#111c33" />
                <stop offset="100%" stopColor="#070b14" />
              </radialGradient>
              <radialGradient id={id("glow")} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={id("blazer")} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3b4c6b" />
                <stop offset="52%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id={id("blazerLight")} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#526687" />
                <stop offset="55%" stopColor="#273449" />
                <stop offset="100%" stopColor="#172033" />
              </linearGradient>
              <linearGradient id={id("skin")} x1="0.18" y1="0" x2="0.88" y2="1">
                <stop offset="0%" stopColor="#f9d8c4" />
                <stop offset="48%" stopColor="#efc0a6" />
                <stop offset="100%" stopColor="#d79a80" />
              </linearGradient>
              <linearGradient id={id("skinShade")} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e5ad94" />
                <stop offset="100%" stopColor="#c68a72" />
              </linearGradient>
              <linearGradient id={id("hair")} x1="0.15" y1="0" x2="0.9" y2="1">
                <stop offset="0%" stopColor="#b9aba0" />
                <stop offset="48%" stopColor="#8a7a6e" />
                <stop offset="100%" stopColor="#554840" />
              </linearGradient>
              <linearGradient id={id("top")} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3a4558" />
                <stop offset="100%" stopColor="#1a2230" />
              </linearGradient>
              <filter id={id("shadow")} x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#020617" floodOpacity="0.45" />
              </filter>
              <filter id={id("soft")} x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="6" />
              </filter>
            </defs>

            {/* Studio backdrop */}
            <rect width="320" height="320" fill={ref("bg")} />
            <circle cx="160" cy="128" r="132" fill={ref("glow")} />
            <circle cx="46" cy="58" r="5" fill="#60a5fa" opacity="0.28" />
            <circle cx="278" cy="92" r="8" fill="#818cf8" opacity="0.2" />
            <circle cx="296" cy="38" r="3" fill="#38bdf8" opacity="0.35" />
            <circle cx="24" cy="128" r="2.5" fill="#a5b4fc" opacity="0.3" />
            <ellipse cx="160" cy="318" rx="160" ry="20" fill="#020617" opacity="0.55" />

            {/* ── Torso / Blazer ── */}
            <g className="avatar-body" filter={ref("shadow")}>
              <path
                d="M 34 322 C 40 278 78 253 120 244 L 200 244 C 242 253 280 278 286 322 Z"
                fill={ref("blazer")}
              />
              {/* Inner top */}
              <path
                d="M 126 246 C 136 236 148 232 160 232 C 172 232 184 236 194 246 L 190 322 L 130 322 Z"
                fill={ref("top")}
              />
              {/* Blazer lapels */}
              <path
                d="M 118 244 C 132 250 142 264 147 281 L 133 322 L 105 322 L 94 277 C 101 260 109 250 118 244 Z"
                fill={ref("blazerLight")}
              />
              <path
                d="M 202 244 C 188 250 178 264 173 281 L 187 322 L 215 322 L 226 277 C 219 260 211 250 202 244 Z"
                fill={ref("blazerLight")}
              />
              {/* Lapel highlight */}
              <path
                d="M 118 247 C 129 253 137 264 142 278"
                stroke="#7c93b8"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.5"
              />
              <path
                d="M 202 247 C 191 253 183 264 178 278"
                stroke="#7c93b8"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.35"
              />
              {/* Laptop edge (bottom right) */}
              <path d="M 262 322 L 300 292 L 322 300 L 322 322 Z" fill="#0b1220" />
              <path d="M 262 322 L 300 292 L 303 296 L 268 322 Z" fill="#334155" opacity="0.75" />
            </g>

            {/* ── Head + Face ── */}
            <g
              className="avatar-head"
              style={{ transformBox: "view-box", transformOrigin: "160px 212px" }}
            >
              {/* Neck */}
              <path
                d="M 143 206 L 177 206 L 181 236 C 174 247 166 250 160 250 C 154 250 146 247 139 236 Z"
                fill={ref("skinShade")}
              />
              <path
                d="M 143 216 C 148 228 154 234 160 235 C 166 234 172 228 177 216 Z"
                fill="#b87d68"
                opacity="0.35"
                filter={ref("soft")}
              />

              {/* Back hair */}
              <path
                d="M 101 140 C 94 96 123 60 161 59 C 200 57 229 89 221 141 C 219 159 215 170 208 179 L 112 179 C 104 169 102 154 101 140 Z"
                fill={ref("hair")}
              />

              {/* Ears + earrings */}
              <ellipse cx="110" cy="142" rx="8" ry="11" fill="#e8b29b" />
              <ellipse cx="210" cy="142" rx="8" ry="11" fill="#d9a088" />
              <circle cx="110" cy="155" r="2.7" fill="#f4d06f" />
              <circle cx="210" cy="155" r="2.7" fill="#f4d06f" />

              {/* Face */}
              <path
                d="M 111 133 C 111 99 134 76 162 76 C 190 76 211 99 211 133 C 211 159 198 185 178 197 C 170 202 164 204 160 204 C 156 204 150 202 142 197 C 122 185 111 159 111 133 Z"
                fill={ref("skin")}
              />
              {/* Face shadow (right side) */}
              <path
                d="M 184 89 C 203 99 211 118 211 137 C 210 160 199 182 179 196 C 193 179 201 157 200 133 C 199 114 193 99 184 89 Z"
                fill="#c98c75"
                opacity="0.3"
              />
              {/* Chin highlight */}
              <ellipse cx="158" cy="191" rx="13" ry="6" fill="#fde3d2" opacity="0.3" />
              {/* Cheeks */}
              <ellipse cx="129" cy="159" rx="11" ry="6" fill="#e89086" opacity="0.32" />
              <ellipse cx="191" cy="159" rx="11" ry="6" fill="#e89086" opacity="0.32" />

              {/* Front hair with volume + highlights */}
              <path
                d="M 107 140 C 101 100 122 65 160 61 C 199 57 228 88 220 137 C 215 117 204 103 185 97 C 168 92 146 94 130 104 C 118 112 111 125 107 140 Z"
                fill={ref("hair")}
              />
              <path
                d="M 126 88 C 142 72 169 68 191 77"
                stroke="#cbbcb0"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.55"
              />
              <path
                d="M 118 105 C 129 90 147 80 167 78"
                stroke="#d8c9bd"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
                opacity="0.4"
              />
              <path
                d="M 195 82 C 208 92 215 107 217 123"
                stroke="#6a5c52"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
                opacity="0.6"
              />

              {/* Eyebrows */}
              <path
                d="M 126 119 Q 139 113 152 117"
                stroke="#6b5b52"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 168 117 Q 181 113 194 119"
                stroke="#6b5b52"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />

              {/* Left eye */}
              <g
                className="avatar-eyes"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              >
                <ellipse cx="140" cy="132" rx="11" ry="6.6" fill="#ffffff" />
                <circle className="avatar-pupil" cx="141" cy="132" r="4.4" fill="#4e6b7b" />
                <circle cx="141" cy="132" r="2.1" fill="#101c26" />
                <circle cx="142.8" cy="130.3" r="1.4" fill="#ffffff" />
                <path
                  d="M 129 129 Q 140 123 151 129"
                  stroke="#4a352f"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse
                  cx="140"
                  cy="132"
                  rx="11"
                  ry="6.6"
                  fill="none"
                  stroke="#6b4b45"
                  strokeWidth="1"
                  opacity="0.55"
                />
              </g>

              {/* Right eye */}
              <g
                className="avatar-eyes"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              >
                <ellipse cx="180" cy="132" rx="11" ry="6.6" fill="#ffffff" />
                <circle className="avatar-pupil" cx="179" cy="132" r="4.4" fill="#4e6b7b" />
                <circle cx="179" cy="132" r="2.1" fill="#101c26" />
                <circle cx="180.8" cy="130.3" r="1.4" fill="#ffffff" />
                <path
                  d="M 169 129 Q 180 123 191 129"
                  stroke="#4a352f"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse
                  cx="180"
                  cy="132"
                  rx="11"
                  ry="6.6"
                  fill="none"
                  stroke="#6b4b45"
                  strokeWidth="1"
                  opacity="0.55"
                />
              </g>

              {/* Nose */}
              <path
                d="M 160 135 C 157 145 155 151 160 154 C 163 155.5 166 154.5 167 152.5"
                stroke="#c98e78"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />

              {/* Closed smile (idle / listening / thinking) */}
              <path
                className="avatar-smile"
                d="M 146 169 Q 160 179 174 169"
                stroke="#9d4450"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />

              {/* Talking mouth (speaking) */}
              <g
                className="avatar-mouth"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              >
                <ellipse cx="160" cy="170" rx="10.5" ry="6.4" fill="#4a151f" />
                <path d="M 151.5 167 Q 160 164.5 168.5 167 L 167.5 170 L 152.5 170 Z" fill="#ffffff" opacity="0.92" />
                <ellipse cx="160" cy="173.5" rx="6.4" ry="2.4" fill="#d67a86" />
              </g>
              {/* Lip accents */}
              <path
                d="M 147 168 Q 153 163 160 165 Q 167 163 173 168"
                stroke="#a44a56"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
                opacity="0.72"
              />
              <path
                d="M 149 175 Q 160 181 171 175"
                stroke="#b75b67"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
                opacity="0.5"
              />
            </g>

            {/* ── Arms & Hand Gestures per state ── */}
            {state === "speaking" && (
              <g>
                {/* Resting arm (viewer left) */}
                <path
                  d="M 92 264 C 76 280 68 300 68 322"
                  stroke={ref("blazer")}
                  strokeWidth="30"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Raised gesturing arm */}
                <g
                  className="avatar-gesture-arm"
                  style={{ transformBox: "view-box", transformOrigin: "232px 264px" }}
                >
                  <path
                    d="M 232 266 C 256 258 274 248 268 236 C 262 226 252 218 250 204"
                    stroke={ref("blazerLight")}
                    strokeWidth="29"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <path
                    d="M 230 262 C 250 256 262 248 264 238"
                    stroke="#7c93b8"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.4"
                  />
                  {/* Shirt cuff */}
                  <ellipse
                    cx="250"
                    cy="203"
                    rx="16"
                    ry="7"
                    fill="#334155"
                    transform="rotate(-18 250 203)"
                  />
                  {/* Open hand */}
                  <g
                    className="avatar-gesture-hand"
                    style={{ transformBox: "view-box", transformOrigin: "252px 202px" }}
                  >
                    <rect x="237" y="150" width="5.8" height="28" rx="2.9" fill="#f2c4ab" transform="rotate(-9 240 164)" />
                    <rect x="244.5" y="143" width="5.8" height="34" rx="2.9" fill="#f5ccb4" />
                    <rect x="252" y="145" width="5.8" height="32" rx="2.9" fill="#f0bfa6" />
                    <rect x="259.5" y="152" width="5.8" height="26" rx="2.9" fill="#eaaf96" transform="rotate(8 262.5 165)" />
                    <ellipse cx="251.5" cy="183" rx="13" ry="16" fill={ref("skin")} />
                    <path
                      d="M 263 183 Q 274 176 272 190 Q 269 198 258 198"
                      fill="#eeb9a0"
                    />
                    <path
                      d="M 245 183 Q 251 188 259 183"
                      stroke="#d69a82"
                      strokeWidth="1.2"
                      fill="none"
                      opacity="0.65"
                    />
                    <path
                      d="M 249 170 Q 251.5 178 250 190"
                      stroke="#d99f87"
                      strokeWidth="1.1"
                      fill="none"
                      opacity="0.45"
                    />
                  </g>
                </g>
              </g>
            )}

            {state === "listening" && (
              <g>
                {/* Resting arm (viewer left) */}
                <path
                  d="M 92 264 C 76 280 68 300 68 322"
                  stroke={ref("blazer")}
                  strokeWidth="30"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Attentive raised hand */}
                <g
                  className="avatar-listen-hand"
                  style={{ transformBox: "view-box", transformOrigin: "232px 264px" }}
                >
                  <path
                    d="M 232 266 C 254 262 266 250 258 236 C 252 226 248 222 248 212"
                    stroke={ref("blazerLight")}
                    strokeWidth="28"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <ellipse
                    cx="248"
                    cy="210"
                    rx="15"
                    ry="6.5"
                    fill="#334155"
                    transform="rotate(-12 248 210)"
                  />
                  <g>
                    <rect x="236" y="177" width="5.4" height="24" rx="2.7" fill="#f2c4ab" transform="rotate(-7 239 189)" />
                    <rect x="243" y="172" width="5.4" height="29" rx="2.7" fill="#f5ccb4" />
                    <rect x="250" y="175" width="5.4" height="26" rx="2.7" fill="#f0bfa6" />
                    <rect x="257" y="181" width="5.4" height="21" rx="2.7" fill="#eaaf96" transform="rotate(9 260 192)" />
                    <ellipse cx="249" cy="205" rx="12" ry="14" fill={ref("skin")} />
                    <path d="M 260 205 Q 269 199 267 210 Q 264 217 255 217" fill="#eeb9a0" />
                  </g>
                </g>
                {/* Listening sound waves beside ear */}
                <g transform="translate(218 136)">
                  <path
                    className="avatar-listen-wave"
                    d="M 4 -8 A 9 9 0 0 1 4 8"
                    stroke="#34d399"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                    style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                  />
                  <path
                    className="avatar-listen-wave"
                    d="M 10 -13 A 14 14 0 0 1 10 13"
                    stroke="#34d399"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.6"
                    style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                  />
                </g>
              </g>
            )}

            {state === "thinking" && (
              <g>
                {/* Resting arm (viewer left) */}
                <path
                  d="M 92 264 C 76 280 68 300 68 322"
                  stroke={ref("blazer")}
                  strokeWidth="30"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Hand on chin */}
                <g
                  className="avatar-think-hand"
                  style={{ transformBox: "view-box", transformOrigin: "228px 264px" }}
                >
                  <path
                    d="M 230 266 C 252 258 262 244 248 228 C 238 216 226 204 212 196"
                    stroke={ref("blazerLight")}
                    strokeWidth="28"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <ellipse
                    cx="211"
                    cy="195"
                    rx="15"
                    ry="6.5"
                    fill="#334155"
                    transform="rotate(28 211 195)"
                  />
                  {/* Curled hand + index finger toward chin */}
                  <ellipse cx="200" cy="187" rx="12" ry="13" fill={ref("skin")} transform="rotate(-26 200 187)" />
                  <path
                    d="M 194 182 Q 184 178 176 180"
                    stroke="#f2c4ab"
                    strokeWidth="6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M 196 190 Q 189 195 181 195"
                    stroke="#e7b29a"
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.9"
                  />
                </g>
                {/* Thinking dots */}
                <g transform="translate(234 84)">
                  <circle className="avatar-think-dot" cx="0" cy="0" r="4" fill="#fbbf24" />
                  <circle className="avatar-think-dot" cx="13" cy="-5" r="4" fill="#fbbf24" style={{ animationDelay: "0.18s" }} />
                  <circle className="avatar-think-dot" cx="26" cy="-10" r="4" fill="#fbbf24" style={{ animationDelay: "0.36s" }} />
                </g>
              </g>
            )}

            {state === "idle" && (
              <g>
                <path
                  d="M 92 264 C 76 280 68 300 68 322"
                  stroke={ref("blazer")}
                  strokeWidth="30"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M 228 264 C 244 280 252 300 252 322"
                  stroke={ref("blazerLight")}
                  strokeWidth="30"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            )}

            {/* Speaking voice waves */}
            {state === "speaking" && (
              <g transform="translate(222 150)">
                <path
                  className="avatar-voice-wave"
                  d="M 0 -6 A 7 7 0 0 1 0 6"
                  stroke="#60a5fa"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                  style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                />
                <path
                  className="avatar-voice-wave"
                  d="M 5 -10 A 12 12 0 0 1 5 10"
                  stroke="#60a5fa"
                  strokeWidth="2"
                  strokeLinecap="round"
                  fill="none"
                  style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                />
                <path
                  className="avatar-voice-wave"
                  d="M 10 -14 A 17 17 0 0 1 10 14"
                  stroke="#60a5fa"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  fill="none"
                  style={{ transformBox: "fill-box", transformOrigin: "left center" }}
                />
              </g>
            )}
          </svg>
        </div>

        {/* Bottom readability gradient */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />

        {/* Dynamic overlay auras */}
        {state === "speaking" && (
          <div className="pointer-events-none absolute inset-0 bg-blue-500/10 mix-blend-screen animate-pulse" />
        )}
        {state === "listening" && (
          <div className="pointer-events-none absolute inset-0 bg-emerald-500/10 mix-blend-screen" />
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

        {/* Bottom Name & Equalizer */}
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
                  height:
                    state === "speaking"
                      ? `${baseHeight}px`
                      : state === "listening"
                      ? "8px"
                      : "3px",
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
