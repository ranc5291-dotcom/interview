// Browser-side speech performance controller for ZenNat.
//
// It combines the neural word timings and decoded audio envelope (real speech
// loudness + rhythm) with the text-derived viseme timeline. The avatar samples
// this at animation-frame rate, so the mouth follows the actual voice rather
// than an arbitrary looping clip.

import {
  buildGestureBeats,
  buildSpeechPlan,
  sampleGestureBeats,
  type AvatarPoseId,
  type GestureBeat,
  type SpeechIntent,
  type SpeechPlan,
  type SpeechWordTiming,
  type VisemeId,
} from "./visemes";

export interface SpeechFrame {
  active: boolean;
  /** Increments for every spoken chunk so animations can restart per beat. */
  session: number;
  viseme: VisemeId;
  previousViseme: VisemeId;
  visemeBlend: number;
  mouthScale: number;
  energy: number;
  progress: number;
  intent: SpeechIntent;
  pose: AvatarPoseId;
  actionLabel: string;
  emphasis: number;
  wordIndex: number;
  beatIndex: number;
}

export interface DecodedSpeechAudio {
  envelope: Float32Array;
  durationMs: number;
  stepMs: number;
}

export interface NeuralChunkInput {
  text: string;
  words?: SpeechWordTiming[] | null;
  durationMs?: number | null;
  audio?: HTMLAudioElement | null;
  decode?: DecodedSpeechAudio | null;
}

const ENVELOPE_STEP_MS = 20;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function inactiveFrame(): SpeechFrame {
  return {
    active: false,
    session: -1,
    viseme: "rest",
    previousViseme: "rest",
    visemeBlend: 1,
    mouthScale: 1,
    energy: 0,
    progress: 0,
    intent: "explanation",
    pose: "settle",
    actionLabel: "Listening attentively",
    emphasis: 0,
    wordIndex: -1,
    beatIndex: 0,
  };
}

class AvatarSpeechController {
  private active = false;
  private plan: SpeechPlan | null = null;
  private beats: GestureBeat[] = [];
  private audio: HTMLAudioElement | null = null;
  private envelope: Float32Array | null = null;
  private envelopeStepMs = ENVELOPE_STEP_MS;
  private durationMs = 0;
  private startedAtPerf = 0;
  private variant = 0;
  private session = 0;
  private decodeContext: AudioContext | null = null;
  private smoothEnergy = 0;
  private lastSamplePerf = 0;

  get isActive(): boolean {
    return this.active;
  }

  get hasAudio(): boolean {
    return Boolean(this.audio);
  }

  /** Decode a neural TTS MP3 blob and extract its real loudness envelope. */
  async analyzeAudioBlob(blob: Blob): Promise<DecodedSpeechAudio | null> {
    if (typeof window === "undefined") return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      if (!this.decodeContext) this.decodeContext = new Ctor();
      const arrayBuffer = await blob.arrayBuffer();
      const decoded = await this.decodeContext.decodeAudioData(arrayBuffer.slice(0));
      const sampleRate = decoded.sampleRate;
      const step = Math.max(1, Math.round((sampleRate * ENVELOPE_STEP_MS) / 1000));
      const frames = Math.max(1, Math.ceil(decoded.length / step));
      const channels: Float32Array[] = [];
      for (let c = 0; c < decoded.numberOfChannels; c += 1) {
        channels.push(decoded.getChannelData(c));
      }
      const rms = new Float32Array(frames);
      let peakRms = 0;
      for (let i = 0; i < frames; i += 1) {
        const start = i * step;
        const end = Math.min(decoded.length, start + step);
        if (end <= start) continue;
        let sum = 0;
        let count = 0;
        for (let j = start; j < end; j += 1) {
          let sample = 0;
          for (let c = 0; c < channels.length; c += 1) sample += channels[c][j] || 0;
          sample /= channels.length || 1;
          sum += sample * sample;
          count += 1;
        }
        const value = count ? Math.sqrt(sum / count) : 0;
        rms[i] = value;
        if (value > peakRms) peakRms = value;
      }

      // Normalize against a robust percentile so quiet voices still animate.
      const sorted = Array.from(rms).sort((a, b) => a - b);
      const percentile = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
      const reference = Math.max(percentile, peakRms * 0.75, 0.015);
      const floor = reference * 0.09;
      const envelope = new Float32Array(frames);
      for (let i = 0; i < frames; i += 1) {
        const normalized = clamp((rms[i] - floor) / Math.max(0.0001, reference - floor), 0, 1);
        envelope[i] = Math.pow(normalized, 0.72);
      }
      return {
        envelope,
        durationMs: setTimeoutDurationMs(decoded.duration),
        stepMs: ENVELOPE_STEP_MS,
      };
    } catch {
      return null;
    }
  }

  /** Begin a chunk rendered by the neural voice backend. */
  startNeuralChunk(input: NeuralChunkInput): SpeechPlan {
    const variant = this.variant;
    this.variant += 1;
    const knownDuration =
      input.durationMs && Number.isFinite(input.durationMs) && input.durationMs > 0
        ? input.durationMs
        : input.decode?.durationMs && input.decode.durationMs > 0
          ? input.decode.durationMs
          : null;
    const plan = buildSpeechPlan(input.text, {
      wordTimings: input.words,
      durationMs: knownDuration,
      variant,
    });
    const decodedDuration =
      input.decode?.envelope && input.decode.durationMs > 0 ? input.decode.durationMs : 0;
    const durationMs = Math.max(plan.durationMs, decodedDuration);
    this.plan = { ...plan, durationMs };
    this.beats = buildGestureBeats(plan.intent, variant, durationMs);
    this.audio = input.audio || null;
    this.envelope = input.decode?.envelope || null;
    this.envelopeStepMs = input.decode?.stepMs || ENVELOPE_STEP_MS;
    this.durationMs = durationMs;
    this.startedAtPerf = performance.now();
    this.lastSamplePerf = this.startedAtPerf;
    this.smoothEnergy = 0;
    this.session += 1;
    this.active = true;
    return this.plan;
  }

  /** Fallback when only text is available (browser voice, muted, etc.). */
  startSyntheticSpeech(text: string, durationMs?: number): SpeechPlan {
    const variant = this.variant;
    this.variant += 1;
    const plan = buildSpeechPlan(text, {
      durationMs,
      variant,
    });
    this.plan = plan;
    this.beats = buildGestureBeats(plan.intent, variant, plan.durationMs);
    this.audio = null;
    this.envelope = null;
    this.envelopeStepMs = ENVELOPE_STEP_MS;
    this.durationMs = plan.durationMs;
    this.startedAtPerf = performance.now();
    this.lastSamplePerf = this.startedAtPerf;
    this.smoothEnergy = 0;
    this.session += 1;
    this.active = true;
    return plan;
  }

  endSpeech(): void {
    this.active = false;
    this.plan = null;
    this.beats = [];
    this.audio = null;
    this.envelope = null;
    this.durationMs = 0;
    this.smoothEnergy = 0;
  }

  private sampleEnvelope(timeMs: number): number {
    const env = this.envelope;
    if (!env || env.length === 0) return 0;
    const pos = Math.max(0, timeMs) / this.envelopeStepMs;
    const index = Math.floor(pos);
    if (index >= env.length - 1) return env[env.length - 1] || 0;
    const frac = pos - index;
    return (env[index] || 0) * (1 - frac) + (env[index + 1] || 0) * frac;
  }

  /** Return the current lip/gesture frame. Safe to call every animation frame. */
  sample(now = performance.now()): SpeechFrame {
    const plan = this.plan;
    if (!this.active || !plan) return inactiveFrame();

    let timeMs: number;
    if (this.audio) {
      const current = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
      timeMs = clamp(current * 1000, 0, this.durationMs);
    } else {
      timeMs = clamp(now - this.startedAtPerf, 0, this.durationMs);
    }

    const progress = this.durationMs > 0 ? clamp(timeMs / this.durationMs, 0, 1) : 0;
    const cues = plan.cues;

    // Locate the active viseme cue.
    let cueIndex = -1;
    let cue = null as (typeof cues)[number] | null;
    for (let i = 0; i < cues.length; i += 1) {
      const c = cues[i];
      if (timeMs >= c.startMs && timeMs < c.endMs) {
        cueIndex = i;
        cue = c;
        break;
      }
      if (c.startMs > timeMs) break;
    }

    let viseme: VisemeId = "rest";
    let previousViseme: VisemeId = "rest";
    let visemeBlend = 1;
    let emphasis = 0;
    let wordIndex = -1;
    let openness = 0;

    if (cue) {
      viseme = cue.viseme;
      openness = cue.openness;
      emphasis = cue.emphasis;
      wordIndex = cue.wordIndex;
      const previous = cues[cueIndex - 1];
      const gapFromPrevious = previous ? Math.max(0, cue.startMs - previous.endMs) : 0;
      if (previous && gapFromPrevious < 70) {
        previousViseme = previous.viseme;
        visemeBlend = clamp((timeMs - cue.startMs) / 38, 0, 1);
      } else {
        // Coming out of a pause: fade in from a neutral mouth.
        previousViseme = "rest";
        visemeBlend = clamp((timeMs - cue.startMs) / 46, 0, 1);
      }
    } else {
      // In a gap between words: close toward neutral, fading from the last cue.
      let last: (typeof cues)[number] | null = null;
      for (let i = cues.length - 1; i >= 0; i -= 1) {
        if (cues[i].endMs <= timeMs) {
          last = cues[i];
          break;
        }
      }
      if (last) {
        previousViseme = last.viseme;
        viseme = "rest";
        visemeBlend = clamp((timeMs - last.endMs) / 55, 0, 1);
        wordIndex = last.wordIndex;
      }
    }

    // Audio-reactive energy: envelope drives real amplitude when available.
    let targetEnergy: number;
    if (this.envelope) {
      const amp = this.sampleEnvelope(timeMs);
      targetEnergy = cue ? clamp(amp * (0.72 + 0.28 * Math.min(1, openness * 1.35)), 0, 1) : 0;
    } else if (cue) {
      const cueProgress = clamp(
        (timeMs - cue.startMs) / Math.max(24, cue.endMs - cue.startMs),
        0,
        1
      );
      const pulse = 0.55 + 0.4 * Math.sin(Math.PI * cueProgress);
      targetEnergy = clamp(pulse * (0.45 + 0.55 * Math.min(1, 0.25 + openness * 0.9)), 0, 1);
    } else {
      targetEnergy = 0;
    }

    const dt = clamp(now - this.lastSamplePerf, 0, 120);
    this.lastSamplePerf = now;
    const timeConstant = targetEnergy > this.smoothEnergy ? 26 : 72;
    const smoothing = 1 - Math.exp(-dt / timeConstant);
    this.smoothEnergy += (targetEnergy - this.smoothEnergy) * smoothing;
    const energy = clamp(this.smoothEnergy, 0, 1);

    const isClosedShape = viseme === "rest" || viseme === "M";
    const mouthScale = isClosedShape ? 1 : clamp(0.28 + 0.8 * energy, 0.24, 1.08);

    const gesture = sampleGestureBeats(this.beats, timeMs);
    const effectiveEmphasis = cue ? clamp(emphasis * (0.55 + 0.45 * energy), 0, 1) : 0;

    return {
      active: true,
      session: this.session,
      viseme,
      previousViseme,
      visemeBlend,
      mouthScale,
      energy,
      progress,
      intent: plan.intent,
      pose: gesture.pose,
      actionLabel: gesture.label,
      emphasis: effectiveEmphasis,
      wordIndex,
      beatIndex: gesture.beatIndex,
    };
  }
}

function setTimeoutDurationMs(seconds: number): number {
  return Math.max(100, Math.round(seconds * 1000));
}

export const avatarSpeech = new AvatarSpeechController();
