"use client";

import NextImage from "next/image";
import { useEffect, useRef, useState } from "react";
import { Loader2, Volume2, Mic, Sparkles, CheckCircle2 } from "lucide-react";
import { avatarSpeech } from "@/lib/avatar/speech-controller";
import {
  AVATAR_IMAGE_SIZE,
  AVATAR_MOUTH_SPRITES,
  AVATAR_POSE_ASSETS,
  AVATAR_STATIC_IMAGES,
  MOUTH_SPRITE_HEIGHT,
  MOUTH_SPRITE_REFERENCE_WIDTH,
  MOUTH_SPRITE_WIDTH,
} from "@/lib/avatar/avatar-assets";
import {
  VISEME_IDS,
  type AvatarPoseId,
  type VisemeId,
} from "@/lib/avatar/visemes";

export type AvatarState = "idle" | "thinking" | "speaking" | "listening";

type Props = {
  state: AvatarState;
  name?: string;
  title?: string;
  compact?: boolean;
  onMaximize?: () => void;
};

const POSTER_IMAGE = AVATAR_STATIC_IMAGES.idle;
const STATE_IMAGES: Record<Exclude<AvatarState, "speaking">, string> = {
  idle: AVATAR_STATIC_IMAGES.idle,
  listening: AVATAR_STATIC_IMAGES.listening,
  thinking: AVATAR_STATIC_IMAGES.thinking,
};

const STATUS_META: Record<
  AvatarState,
  { label: string; subtitle: string; frame: string; motion: string }
> = {
  speaking: {
    label: "Speaking",
    subtitle: "Lip-synced voice with natural hand gestures",
    frame: "border-blue-500 shadow-blue-500/25 ring-4 ring-blue-500/20",
    motion: "avatar-hr-speaking",
  },
  listening: {
    label: "Listening",
    subtitle: "Listening attentively — nod, speak clearly",
    frame: "border-emerald-500 shadow-emerald-500/25 ring-4 ring-emerald-500/20",
    motion: "avatar-hr-listening",
  },
  thinking: {
    label: "Thinking",
    subtitle: "Considering your answer & preparing a follow-up",
    frame: "border-amber-400 shadow-amber-400/25 ring-4 ring-amber-400/20",
    motion: "avatar-hr-thinking",
  },
  idle: {
    label: "Ready",
    subtitle: "ZenNat is ready when you are",
    frame: "border-slate-800 shadow-black/60",
    motion: "avatar-hr-idle",
  },
};

const EQ_BARS = [12, 20, 9, 17, 8];

// ---------------------------------------------------------------------------
// Shared asset cache (the room can render the same avatar in several places)
// ---------------------------------------------------------------------------

interface AvatarAssetCache {
  poses: Partial<Record<AvatarPoseId, HTMLImageElement>>;
  mouths: Partial<Record<VisemeId, HTMLImageElement>>;
  statics: Partial<Record<keyof typeof AVATAR_STATIC_IMAGES, HTMLImageElement>>;
  skin: Partial<Record<AvatarPoseId, string>>;
}

let avatarAssetCache: AvatarAssetCache | null = null;
let avatarAssetPromise: Promise<AvatarAssetCache> | null = null;

function loadBrowserImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load avatar asset: ${src}`));
    img.src = src;
  });
}

function sampleSkinTone(img: HTMLImageElement, x: number, y: number): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_IMAGE_SIZE;
    canvas.height = AVATAR_IMAGE_SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "rgb(203, 167, 151)";
    ctx.drawImage(img, 0, 0, AVATAR_IMAGE_SIZE, AVATAR_IMAGE_SIZE);
    const px = Math.max(0, Math.min(AVATAR_IMAGE_SIZE - 1, Math.round(x)));
    const py = Math.max(0, Math.min(AVATAR_IMAGE_SIZE - 1, Math.round(y)));
    const [r, g, b] = ctx.getImageData(px, py, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return "rgb(203, 167, 151)";
  }
}

function loadAvatarAssets(): Promise<AvatarAssetCache> {
  if (avatarAssetCache) return Promise.resolve(avatarAssetCache);
  if (avatarAssetPromise) return avatarAssetPromise;

  avatarAssetPromise = (async () => {
    const cache: AvatarAssetCache = { poses: {}, mouths: {}, statics: {}, skin: {} };
    const poseEntries = Object.values(AVATAR_POSE_ASSETS);
    const results = await Promise.allSettled([
      ...poseEntries.map((p) => loadBrowserImage(p.src)),
      ...VISEME_IDS.map((v) => loadBrowserImage(AVATAR_MOUTH_SPRITES[v])),
      ...(Object.keys(AVATAR_STATIC_IMAGES) as (keyof typeof AVATAR_STATIC_IMAGES)[]).map(
        (k) => loadBrowserImage(AVATAR_STATIC_IMAGES[k])
      ),
    ]);

    let cursor = 0;
    for (const pose of poseEntries) {
      const result = results[cursor++];
      if (result.status === "fulfilled") {
        cache.poses[pose.id] = result.value;
        // Sample the eyelid/upper-cheek skin so blinking blends with the face.
        cache.skin[pose.id] = sampleSkinTone(
          result.value,
          pose.eyes[0].x - 4,
          pose.eyes[0].y + 16
        );
      }
    }
    for (const viseme of VISEME_IDS) {
      const result = results[cursor++];
      if (result.status === "fulfilled") cache.mouths[viseme] = result.value;
    }
    for (const key of Object.keys(AVATAR_STATIC_IMAGES) as (keyof typeof AVATAR_STATIC_IMAGES)[]) {
      const result = results[cursor++];
      if (result.status === "fulfilled") cache.statics[key] = result.value;
    }

    avatarAssetCache = cache;
    return cache;
  })().catch((error) => {
    avatarAssetPromise = null;
    throw error;
  });

  return avatarAssetPromise;
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  anchor: { cx: number; cy: number; width: number },
  current: VisemeId,
  previous: VisemeId,
  blend: number,
  mouthScale: number,
  cache: AvatarAssetCache
) {
  const currentImg = cache.mouths[current] || cache.mouths.rest;
  const previousImg = cache.mouths[previous] || cache.mouths.rest;
  if (!currentImg && !previousImg) return;

  const drawW = anchor.width * (MOUTH_SPRITE_WIDTH / MOUTH_SPRITE_REFERENCE_WIDTH);
  const drawH = drawW * (MOUTH_SPRITE_HEIGHT / MOUTH_SPRITE_WIDTH);

  const paint = (img: HTMLImageElement | undefined, opacity: number, scaleY: number) => {
    if (!img || opacity <= 0.004) return;
    ctx.save();
    ctx.translate(anchor.cx, anchor.cy);
    ctx.scale(1, scaleY);
    const baseAlpha = ctx.globalAlpha;
    ctx.globalAlpha = baseAlpha * Math.min(1, Math.max(0, opacity));
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  };

  if (previous !== current && blend < 0.999) {
    paint(previousImg, 1 - blend, mouthScale);
  }
  paint(currentImg, blend, mouthScale);
}

function drawBlink(
  ctx: CanvasRenderingContext2D,
  eyes: [{ x: number; y: number }, { x: number; y: number }],
  amount: number,
  skin: string
) {
  if (amount <= 0.01) return;
  const baseAlpha = ctx.globalAlpha;
  ctx.save();
  for (const eye of eyes) {
    // Eyelid covers the open eye.
    ctx.globalAlpha = baseAlpha * 0.96 * amount;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(eye.x, eye.y, 20, 9 * amount + 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Closed lash line.
    if (amount > 0.45) {
      ctx.globalAlpha = baseAlpha * Math.min(1, (amount - 0.35) * 1.5);
      ctx.strokeStyle = "rgba(62, 38, 34, 0.82)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(eye.x - 15, eye.y + 1.5);
      ctx.quadraticCurveTo(eye.x, eye.y - 2.5, eye.x + 15, eye.y + 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * ZenNat live avatar.
 *
 * Instead of looping one stock video, the avatar is a photo puppet built from
 * the original footage: clean gesture poses are selected by speech intent
 * (greeting, explanation, question, key point, wrap-up), and a mouth rig is
 * driven by the real TTS word timings + decoded audio envelope. Lip movement
 * therefore follows what is actually being said, pauses when the voice pauses,
 * and expressive hand gestures vary with the sentence.
 */
export function InterviewAvatar({
  state,
  name = "ZenNat",
  title = "Senior HR & Technical Interviewer",
  compact = false,
}: Props) {
  const meta = STATUS_META[state];
  const isSpeaking = state === "speaking";
  const isListening = state === "listening";
  const isThinking = state === "thinking";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<AvatarState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const [assetsReady, setAssetsReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveAction, setLiveAction] = useState<string | null>(null);

  const poseDisplayRef = useRef<{
    current: AvatarPoseId;
    previous: AvatarPoseId | null;
    changedAt: number;
  }>({ current: "settle", previous: null, changedAt: 0 });
  const beatRef = useRef({ session: -1, beatIndex: -1 });
  const blinkRef = useRef({ nextAt: 0, startAt: -10000 });
  const liveActionRef = useRef<string | null>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadAvatarAssets()
      .then((cache) => {
        if (cancelled) return;
        if (Object.keys(cache.poses).length > 0 && Object.keys(cache.mouths).length > 0) {
          setAssetsReady(true);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!assetsReady) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let raf = 0;
    const size = AVATAR_IMAGE_SIZE;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const cache = avatarAssetCache;
      if (!cache) return;
      const currentState = stateRef.current;
      const reduced = reducedMotionRef.current;
      const t = now / 1000;

      ctx.clearRect(0, 0, size, size);

      // ---- Non-speaking states: stills with subtle human motion ---------
      if (currentState !== "speaking") {
        const still =
          currentState === "listening"
            ? cache.statics.listening
            : currentState === "thinking"
              ? cache.statics.thinking
              : cache.statics.idle;
        if (!still) return;

        let zoom = 1.035;
        let tx = 0;
        let ty = 0;
        let rot = 0;
        if (!reduced) {
          if (currentState === "listening") {
            zoom = 1.03 + 0.008 * Math.sin(t * 1.1);
            ty = 2.1 * Math.sin(t * 1.85);
            rot = 0.35 * Math.sin(t * 1.15);
          } else if (currentState === "thinking") {
            zoom = 1.036 + 0.006 * Math.sin(t * 0.6);
            ty = -1 + 1.1 * Math.sin(t * 0.75);
            rot = -0.85 + 0.35 * Math.sin(t * 0.65);
            tx = -1.2;
          } else {
            zoom = 1.025 + 0.012 * Math.sin(t * 0.55);
            ty = 1.2 * Math.sin(t * 0.55);
            rot = 0.12 * Math.sin(t * 0.4);
          }
        }

        ctx.save();
        ctx.translate(320, 340);
        ctx.scale(zoom, zoom);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.translate(-320 + tx, -340 + ty);
        ctx.drawImage(still, 0, 0, size, size);
        ctx.restore();

        if (liveActionRef.current !== null) {
          liveActionRef.current = null;
          setLiveAction(null);
        }
        return;
      }

      // ---- Speaking: gesture pose + audio-synced mouth -------------------
      const frame = avatarSpeech.sample(now);
      const active = frame.active;
      const targetPose: AvatarPoseId = active ? frame.pose : "settle";
      const poseState = poseDisplayRef.current;

      if (active) {
        const beatChanged =
          beatRef.current.session !== frame.session ||
          beatRef.current.beatIndex !== frame.beatIndex;
        if (beatChanged) {
          beatRef.current = { session: frame.session, beatIndex: frame.beatIndex };
          if (poseState.current === targetPose) poseState.changedAt = now;
        }
      }
      if (poseState.current !== targetPose) {
        poseState.previous = poseState.current;
        poseState.current = targetPose;
        poseState.changedAt = now;
      }
      const poseSince = now - poseState.changedAt;
      const crossfade = reduced ? 1 : Math.min(1, poseSince / 260);

      // Head / body motion matched to the gesture.
      let zoom = 1.04;
      let tx = 0;
      let ty = 0;
      let rot = 0;
      if (!reduced && active) {
        const since = poseSince / 1000;
        switch (targetPose) {
          case "greet": {
            zoom = 1.045 + 0.006 * Math.sin(t * 1.4);
            ty = 2.0 * Math.sin(since * 5.5) * Math.exp(-since * 2.4) + 1.0 * Math.sin(t * 1.8);
            rot = 0.3 * Math.sin(t * 1.5);
            break;
          }
          case "ask": {
            zoom = 1.05 + 0.007 * Math.sin(t * 1.7);
            tx = -1.2 + 0.8 * Math.sin(t * 0.9);
            ty = -1.4 + 1.0 * Math.sin(t * 1.35);
            rot = -0.65 + 0.35 * Math.sin(t * 1.2);
            break;
          }
          case "emphasis": {
            zoom = 1.05 + 0.006 * Math.sin(t * 1.8);
            ty =
              -2.6 * Math.max(0, Math.sin(since * 6.2)) * Math.exp(-since * 2.1) -
              1.0 * frame.emphasis +
              0.8 * Math.sin(t * 2.2);
            rot = 0.35 * Math.sin(t * 1.4);
            break;
          }
          case "explain": {
            zoom = 1.045 + 0.008 * Math.sin(t * 2.0);
            tx = 2.0 * Math.sin(t * 0.78);
            ty = 1.1 * Math.sin(t * 1.45);
            rot = 0.5 * Math.sin(t * 0.9 + 0.35);
            break;
          }
          case "settle":
          default: {
            zoom = 1.036 + 0.007 * Math.sin(t * 0.7);
            tx = 0.7 * Math.sin(t * 0.55);
            ty = 1.0 * Math.sin(t * 0.8);
            rot = 0.18 * Math.sin(t * 0.6);
            break;
          }
        }
      }

      const blink = blinkRef.current;
      if (!reduced) {
        if (blink.nextAt === 0) blink.nextAt = now + 1600 + Math.random() * 1900;
        if (now >= blink.nextAt) {
          blink.startAt = now;
          blink.nextAt = now + 2300 + Math.random() * 2400;
        }
      }
      const blinkProgress = (now - blink.startAt) / 135;
      const blinkAmount =
        !reduced && blinkProgress >= 0 && blinkProgress < 1
          ? Math.sin(Math.PI * blinkProgress)
          : 0;

      const applyMotion = () => {
        ctx.save();
        ctx.translate(320, 340);
        ctx.scale(zoom, zoom);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.translate(-320 + tx, -340 + ty);
      };

      const paintPose = (
        poseId: AvatarPoseId,
        alpha: number,
        withFaceLayer: boolean
      ) => {
        const pose = AVATAR_POSE_ASSETS[poseId];
        const img = cache.poses[poseId];
        if (!img) return;
        applyMotion();
        ctx.globalAlpha *= alpha;
        ctx.drawImage(img, 0, 0, size, size);
        if (withFaceLayer) {
          const baseAlpha = ctx.globalAlpha;
          drawBlink(
            ctx,
            pose.eyes,
            blinkAmount,
            cache.skin[poseId] || "rgb(203,167,151)"
          );
          ctx.globalAlpha = baseAlpha;
          const viseme: VisemeId = active ? frame.viseme : "rest";
          const previousViseme: VisemeId = active ? frame.previousViseme : "rest";
          drawMouth(
            ctx,
            pose.mouth,
            viseme,
            previousViseme,
            active ? frame.visemeBlend : 1,
            active ? frame.mouthScale : 1,
            cache
          );
        }
        ctx.restore();
      };

      if (poseState.previous && crossfade < 0.999) {
        paintPose(poseState.previous, 1, false);
        paintPose(poseState.current, crossfade, true);
      } else {
        paintPose(poseState.current, 1, true);
      }

      const nextAction = active ? frame.actionLabel : "Preparing to speak…";
      if (liveActionRef.current !== nextAction) {
        liveActionRef.current = nextAction;
        setLiveAction(nextAction);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [assetsReady]);

  const zoomClass = compact ? "scale-[1.72] origin-[50%_20%]" : "";
  const fallbackImage = isSpeaking ? POSTER_IMAGE : STATE_IMAGES[state];
  const subtitle = isSpeaking ? liveAction || meta.subtitle : meta.subtitle;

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
        <div className={`absolute inset-0 ${meta.motion}`}>
          <NextImage
            src={fallbackImage}
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes={compact ? "128px" : "320px"}
            className={`object-cover object-center ${zoomClass}`}
          />
        </div>

        {/* Live canvas avatar: gesture poses + audio-synced mouth rig */}
        <canvas
          ref={canvasRef}
          width={AVATAR_IMAGE_SIZE}
          height={AVATAR_IMAGE_SIZE}
          role="img"
          aria-label={`${name} — AI interviewer (${state})`}
          className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${zoomClass} ${
            assetsReady ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Thinking dimmer */}
        {isThinking && (
          <div className="pointer-events-none absolute inset-0 bg-slate-950/40 backdrop-blur-[1px]" />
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
            <span>{compact ? "ZENNAT" : "AI INTERVIEWER · HR"}</span>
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
            ) : isThinking ? (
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
        {isThinking && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950/70 backdrop-blur border border-amber-400/30">
              {[0, 0.18, 0.36].map((delay) => (
                <span
                  key={delay}
                  className="h-2 w-2 rounded-full bg-amber-300 animate-bounce shadow-lg shadow-amber-500/40"
                  style={{ animationDelay: `${delay}s` }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Listening attentive cue (subtle nod bubble) */}
        {isListening && !compact && (
          <div className="pointer-events-none absolute right-2.5 bottom-12 z-10 px-2 py-1 rounded-full bg-emerald-950/80 backdrop-blur border border-emerald-500/30 text-[10px] font-medium text-emerald-200 flex items-center gap-1">
            <span className="inline-block animate-bounce">♪</span>
            <span>Nodding along</span>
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
        <div className="mt-3 flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800 text-[11px] text-slate-400 max-w-full">
          <Sparkles className="h-3 w-3 text-blue-400 shrink-0" />
          <span className="truncate">{subtitle}</span>
        </div>
      )}
    </div>
  );
}
