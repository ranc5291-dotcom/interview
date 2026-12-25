"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceStatus = "idle" | "listening" | "speaking" | "transcribing";

interface UseVoiceRecorderOptions {
  topic?: string;
  autoStopOnSilence?: boolean;
  silenceMs?: number;
  maxDurationMs?: number;
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
}

const CALIBRATION_MS = 400;
const MIN_SPEECH_MS = 250;
const MIN_THRESHOLD = 0.018;
const MAX_THRESHOLD = 0.085;
const SAMPLE_INTERVAL_MS = 80;
const DEFAULT_SILENCE_MS = 2200;
const DEFAULT_MAX_DURATION_MS = 90000;

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
}

export function useVoiceRecorder({
  topic,
  autoStopOnSilence = true,
  silenceMs = DEFAULT_SILENCE_MS,
  maxDurationMs = DEFAULT_MAX_DURATION_MS,
  onTranscript,
  onError,
}: UseVoiceRecorderOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [hasDetectedSpeech, setHasDetectedSpeech] = useState(false);

  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const topicRef = useRef(topic);
  const autoStopRef = useRef(autoStopOnSilence);

  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);
  useEffect(() => { topicRef.current = topic; }, [topic]);
  useEffect(() => { autoStopRef.current = autoStopOnSilence; }, [autoStopOnSilence]);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const shouldTranscribeRef = useRef(false);
  const isMountedRef = useRef(true);
  const startedAtRef = useRef(0);
  const statusRef = useRef<VoiceStatus>("idle");

  const updateStatus = useCallback((next: VoiceStatus) => {
    statusRef.current = next;
    if (isMountedRef.current) setStatus(next);
  }, []);

  const cleanupMedia = useCallback(() => {
    if (vadTimerRef.current) {
      clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (isMountedRef.current) {
      setAudioLevel(0);
      setHasDetectedSpeech(false);
    }
  }, []);

  const transcribeBlob = useCallback(
    async (blob: Blob, durationMs: number) => {
      if (blob.size < 1200) {
        updateStatus("idle");
        onTranscriptRef.current("");
        return;
      }

      updateStatus("transcribing");

      try {
        const mimeType = blob.type || "audio/webm";
        const ext = extensionForMime(mimeType);
        const file = new File([blob], `recording.${ext}`, { type: mimeType });

        const formData = new FormData();
        formData.append("audio", file);
        formData.append("durationMs", String(Math.round(durationMs)));
        if (topicRef.current) formData.append("topic", topicRef.current);

        const res = await fetch("/api/interview/transcribe", {
          method: "POST",
          body: formData,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Transcription failed");
        }

        const text = typeof data.text === "string" ? data.text.trim() : "";
        updateStatus("idle");
        onTranscriptRef.current(text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not transcribe audio";
        console.error("[VoiceRecorder] Transcription error:", msg);
        updateStatus("idle");
        onErrorRef.current?.(msg);
      }
    },
    [updateStatus]
  );

  const stopAndTranscribe = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    shouldTranscribeRef.current = true;
    try {
      rec.stop();
    } catch {
      cleanupMedia();
      updateStatus("idle");
    }
  }, [cleanupMedia, updateStatus]);

  const cancel = useCallback(() => {
    shouldTranscribeRef.current = false;
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    chunksRef.current = [];
    cleanupMedia();
    updateStatus("idle");
  }, [cleanupMedia, updateStatus]);

  const start = useCallback(async () => {
    if (statusRef.current === "listening" || statusRef.current === "speaking" || statusRef.current === "transcribing") {
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onErrorRef.current?.("Microphone access is not supported in this browser. Please use Chrome, Edge, or Firefox.");
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      onErrorRef.current?.("Audio recording is not supported in this browser.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      const name = err && typeof err === "object" && "name" in err ? String((err as { name: string }).name) : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        onErrorRef.current?.("Microphone permission was denied. Allow mic access in your browser settings to speak.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        onErrorRef.current?.("No microphone detected. Please connect a microphone or type your answer.");
      } else {
        onErrorRef.current?.("Could not access microphone. You can still type your answer below.");
      }
      return;
    }

    if (!isMountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    mediaStreamRef.current = stream;
    chunksRef.current = [];
    shouldTranscribeRef.current = true;
    startedAtRef.current = Date.now();

    const mimeType = pickSupportedMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const durationMs = Date.now() - startedAtRef.current;
      const recordedChunks = chunksRef.current;
      const finalMime = recorder.mimeType || mimeType || "audio/webm";
      const shouldSend = shouldTranscribeRef.current;

      recorderRef.current = null;
      chunksRef.current = [];
      cleanupMedia();

      if (!shouldSend || !isMountedRef.current) {
        updateStatus("idle");
        return;
      }

      const blob = new Blob(recordedChunks, { type: finalMime });
      void transcribeBlob(blob, durationMs);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    updateStatus("listening");

    // Set up Web Audio RMS Voice Activity Detection + live mic meter
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.2;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const data = new Float32Array(analyser.fftSize);
      const ambientSamples: number[] = [];
      let speechThreshold = 0.032;
      let calibrated = false;
      let activeSpeechAccumMs = 0;
      let hasSpoken = false;
      let lastSpeechAt = 0;

      vadTimerRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getFloatTimeDomainData(data);

        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          sumSq += data[i] * data[i];
        }
        const rms = Math.sqrt(sumSq / data.length);
        const normalized = Math.min(1, rms * 10);
        if (isMountedRef.current) setAudioLevel(normalized);

        const elapsed = Date.now() - startedAtRef.current;

        // Hard safety limit
        if (elapsed >= maxDurationMs) {
          if (hasSpoken) stopAndTranscribe();
          else cancel();
          return;
        }

        // Ambient noise calibration
        if (!calibrated) {
          ambientSamples.push(rms);
          if (elapsed >= CALIBRATION_MS) {
            const avgAmbient =
              ambientSamples.reduce((a, b) => a + b, 0) / Math.max(1, ambientSamples.length);
            speechThreshold = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, avgAmbient * 2.8 + 0.012));
            calibrated = true;
          }
          return;
        }

        if (rms >= speechThreshold) {
          activeSpeechAccumMs += SAMPLE_INTERVAL_MS;
          lastSpeechAt = Date.now();
          if (!hasSpoken && activeSpeechAccumMs >= MIN_SPEECH_MS) {
            hasSpoken = true;
            if (isMountedRef.current) setHasDetectedSpeech(true);
            updateStatus("speaking");
          }
        } else if (!hasSpoken) {
          activeSpeechAccumMs = Math.max(0, activeSpeechAccumMs - SAMPLE_INTERVAL_MS / 2);
        }

        // Auto-stop after silence following real speech
        if (autoStopRef.current && hasSpoken && Date.now() - lastSpeechAt >= silenceMs) {
          stopAndTranscribe();
        }
      }, SAMPLE_INTERVAL_MS);
    } catch {
      // If AudioContext fails, manual Stop & Send still works cleanly
    }
  }, [cancel, cleanupMedia, maxDurationMs, silenceMs, stopAndTranscribe, transcribeBlob, updateStatus]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      shouldTranscribeRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try { recorderRef.current.stop(); } catch { /* ignore */ }
      }
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    status,
    isRecording: status === "listening" || status === "speaking",
    isTranscribing: status === "transcribing",
    hasDetectedSpeech,
    audioLevel,
    start,
    stopAndTranscribe,
    cancel,
  };
}
