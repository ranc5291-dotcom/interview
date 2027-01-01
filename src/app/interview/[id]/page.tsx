"use client";

import { useState, use, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Mic, MicOff, PhoneOff, Code, MessageSquare, Send, Loader2, Volume2, VolumeX, Camera, CameraOff, Square, Maximize2, Minimize2 } from "lucide-react";
import type { InterviewState, AnswerEvaluation, CodeContextInput } from "@/lib/interview/engine";
import { getActiveQuestion, getStarterTemplateForLanguage, formatCodingDisplayTextForLanguage, sectionForCodingLanguage, type PlannedQuestion } from "@/lib/interview/question-bank";
import { formatTextForSpeech, splitTextIntoSpeechChunks, pickBestEnglishVoice } from "@/lib/interview/speech-pronunciation";
import { CodeEditorPanel, type ExecutionMeta } from "@/components/interview/CodeEditorPanel";
import { QuestionPanel } from "@/components/interview/QuestionPanel";
import { StageStepper } from "@/components/interview/StageStepper";
import { InterviewAvatar } from "@/components/interview/InterviewAvatar";
import { CodingReadOverlay } from "@/components/interview/CodingReadOverlay";
import { InterviewStartupDialog } from "@/components/interview/InterviewStartupDialog";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";
import { avatarSpeech } from "@/lib/avatar/speech-controller";
import { decodeWordTimings } from "@/lib/avatar/tts-timing";
import type { SpeechWordTiming } from "@/lib/avatar/visemes";

interface Message { role: "ai" | "user"; content: string; }
interface NeuralSpeechChunk { blob: Blob; words: SpeechWordTiming[]; }

const DEFAULT_CODE_BY_LANG: Record<string, string> = {
  javascript: `// JavaScript / Node.js
function solution() {
  console.log("Ready to code.");
}

solution();`,
  python: `# Python 3
def solution():
    # Write your solution here
    print("Ready to code.")

if __name__ == "__main__":
    solution()`,
  typescript: `// TypeScript
function solution(): void {
  console.log("Ready to code.");
}

solution();`,
  cpp: `// C++
#include <iostream>
#include <vector>
#include <string>

int main() {
    std::cout << "Ready to code." << std::endl;
    return 0;
}`,
  java: `// Java
class Main {
    public static void main(String[] args) {
        System.out.println("Ready to code.");
    }
}`,
  c: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    printf("Ready to code.\\n");
    return 0;
}`,
  sql: `-- Database Schema available:
-- employees(id, name, salary, department_id, manager_id, hire_date)
-- departments(id, name, location)
-- customers(id, name, email, country)
-- orders(id, customer_id, order_date, amount, status)

SELECT * FROM employees LIMIT 5;`,
  go: `package main

import "fmt"

func main() {
    fmt.Println("Ready to code.")
}`,
  rust: `fn main() {
    println!("Ready to code.");
}`,
  csharp: `using System;

class Program {
    static void Main() {
        Console.WriteLine("Ready to code.");
    }
}`,
};

export default function InterviewRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  // Config from sessionStorage
  const [interviewConfig, setInterviewConfig] = useState<Record<string, unknown>>({});

  // Conversation state
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [interviewState, setInterviewState] = useState<InterviewState | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<AnswerEvaluation | null>(null);
  const [phase, setPhase] = useState("introduction");
  const [view, setView] = useState<"chat" | "code">("chat");
  const [timeLeft, setTimeLeft] = useState(30 * 60);
  const [isEndingSession, setIsEndingSession] = useState(false);

  // Voice & Audio state
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceEngine, setVoiceEngine] = useState<"idle" | "neural" | "browser">("idle");
  const [backendStatus, setBackendStatus] = useState<"checking" | "ok" | "unavailable">("checking");
  const [chatError, setChatError] = useState<string | null>(null);
  const [isAutoMode, setIsAutoMode] = useState(true); // Hands-Free default ON

  // Camera state
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Code editor state
  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [codeContent, setCodeContent] = useState(DEFAULT_CODE_BY_LANG.javascript);
  const [isCodeRunning, setIsCodeRunning] = useState(false);
  const [codeOutput, setCodeOutput] = useState("> Press 'Run Code' to execute your solution...");
  const [codeStatus, setCodeStatus] = useState<"idle" | "success" | "error">("idle");
  const [sqlTableData, setSqlTableData] = useState<{ columns: string[]; values: unknown[][]; rowCount: number } | null>(null);
  const [executionMeta, setExecutionMeta] = useState<ExecutionMeta>(null);
  const [showFloatingAvatar, setShowFloatingAvatar] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);
  // 60-second "understand the problem" read phase shown when a coding question starts.
  const [codingRead, setCodingRead] = useState<{ qid: string; until: number } | null>(null);

  // Avatar state: idle | thinking | speaking | listening
  const [avatarState, setAvatarState] = useState<"idle" | "thinking" | "speaking" | "listening">("idle");
  // Fullscreen chrome: the top bar hides until the mouse nears the top edge.
  const [headerHovered, setHeaderHovered] = useState(false);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenContextRef = useRef<string | null>(null);

  const [showStartupDialog, setShowStartupDialog] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const immersiveHidden = isFullscreen && sessionReady && !headerHovered;
  const [screenShareActive, setScreenShareActive] = useState(false);
  const [isAnalyzingScreen, setIsAnalyzingScreen] = useState(false);
  const [, setLastScreenAnalysis] = useState<string | null>(null);

  // Always-fresh refs to eliminate stale closures inside voice & TTS callbacks
  const interviewStateRef = useRef<InterviewState | null>(null);
  const inputValueRef = useRef("");
  const selectedLanguageRef = useRef("javascript");
  const codeContentRef = useRef(DEFAULT_CODE_BY_LANG.javascript);
  const codeStatusRef = useRef<"idle" | "success" | "error">("idle");
  const codeOutputRef = useRef("> Press 'Run Code' to execute your solution...");
  const timeLeftRef = useRef(30 * 60);
  const hasEndedRef = useRef(false);
  const isAutoModeRef = useRef(true);
  const isAiSpeakingRef = useRef(false);
  const isLoadingRef = useRef(false);
  const isTtsRef = useRef(true);
  const ttsFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speakSessionRef = useRef(0);
  const hasInitializedRef = useRef(false);
  const codingAutoFsRef = useRef(false);
  const codingReadRef = useRef<string | null>(null);
  const sessionFsRef = useRef(false);
  const sendMessageRef = useRef<
    (overrideText?: string, options?: { codeContext?: CodeContextInput }) => Promise<void>
  >(async () => {});
  const startVoiceRef = useRef<() => Promise<void>>(async () => {});
  const cancelVoiceRef = useRef<() => void>(() => {});

  useEffect(() => { interviewStateRef.current = interviewState; }, [interviewState]);
  useEffect(() => { inputValueRef.current = inputValue; }, [inputValue]);
  useEffect(() => { selectedLanguageRef.current = selectedLanguage; }, [selectedLanguage]);
  useEffect(() => { codeContentRef.current = codeContent; }, [codeContent]);
  useEffect(() => { codeStatusRef.current = codeStatus; }, [codeStatus]);
  useEffect(() => { codeOutputRef.current = codeOutput; }, [codeOutput]);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);
  useEffect(() => { isTtsRef.current = isTtsEnabled; }, [isTtsEnabled]);
  useEffect(() => { isLoadingRef.current = isLoading; }, [isLoading]);
  useEffect(() => { isAutoModeRef.current = isAutoMode; }, [isAutoMode]);

  // ── Fullscreen interview room ──
  const sessionReadyRef = useRef(false);
  const isEndingSessionRef = useRef(false);
  useEffect(() => { sessionReadyRef.current = sessionReady; }, [sessionReady]);
  useEffect(() => { isEndingSessionRef.current = isEndingSession; }, [isEndingSession]);

  useEffect(() => {
    const syncFullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setFullscreenNotice(null);
      } else if (sessionReadyRef.current && !isEndingSessionRef.current) {
        setFullscreenNotice(
          "Fullscreen was exited. Re-enter fullscreen so the bottom taskbar stays hidden during the interview."
        );
      }
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    syncFullscreen();
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const enterInterviewFullscreen = useCallback(async (options?: { silent?: boolean }) => {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen();
      }
    } catch {
      if (!options?.silent) {
        setFullscreenNotice(
          "Fullscreen was blocked by your browser. Click the Fullscreen button to hide the taskbar."
        );
      }
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else {
        setFullscreenNotice("Fullscreen is not supported by this browser.");
      }
    } catch {
      setFullscreenNotice(
        "Fullscreen was blocked by your browser. Press F11 or click Fullscreen again."
      );
    }
  }, []);

  // Stops any neural audio currently playing from the FastAPI voice backend.
  const stopNeuralAudio = useCallback(() => {
    avatarSpeech.endSpeech();
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onplaying = null;
      audio.onpause = null;
      try {
        audio.pause();
      } catch {
        // ignore
      }
      audio.removeAttribute("src");
      try {
        audio.load();
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const voiceRecorder = useVoiceRecorder({
    topic: (interviewConfig.topic as string) || "software engineering",
    autoStopOnSilence: isAutoMode,
    silenceMs: 2200,
    onTranscript: (text) => {
      if (text) {
        setVoiceError(null);
        setInputValue(text);
        if (isAutoModeRef.current) {
          void sendMessageRef.current(text);
        }
      } else if (isAutoModeRef.current && !isAiSpeakingRef.current && !isLoadingRef.current) {
        // Silent clip / dropped noise — re-arm listener smoothly
        setTimeout(() => {
          if (isAutoModeRef.current && !isAiSpeakingRef.current && !isLoadingRef.current) {
            void startVoiceRef.current();
          }
        }, 300);
      }
    },
    onError: (msg) => {
      setVoiceError(msg);
      // Pause auto loop on permission/hardware errors so we don't spam alerts
      if (/permission|denied|no microphone|not supported/i.test(msg)) {
        setIsAutoMode(false);
        isAutoModeRef.current = false;
      }
    },
  });

  const {
    isRecording,
    isTranscribing,
    hasDetectedSpeech,
    audioLevel,
    start: startVoice,
    stopAndTranscribe: stopVoiceAndSend,
    cancel: cancelVoice,
  } = voiceRecorder;

  useEffect(() => { startVoiceRef.current = startVoice; }, [startVoice]);
  useEffect(() => { cancelVoiceRef.current = cancelVoice; }, [cancelVoice]);

  // Immersive coding: during the coding stage with the workspace open only the
  // code environment stays visible — sides, camera watch panel and footer hide.
  const codingImmersive = phase === "coding" && view === "code";

  // Derive the displayed avatar state from explicit TTS/LLM states + live voice flags
  const displayAvatarState: "idle" | "thinking" | "speaking" | "listening" =
    avatarState === "speaking" || avatarState === "thinking"
      ? avatarState
      : isRecording
      ? "listening"
      : isTranscribing
      ? "thinking"
      : avatarState === "listening"
      ? "idle"
      : avatarState;

  // Auto-scroll ONLY the transcript container. scrollIntoView() also scrolled
  // the outer document, which pushed the header/sidebar down as messages grew.
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isLoading]);

  // End session cleanly & redirect to report
  const finishInterview = useCallback((reason: "time_up" | "completed" | "manual") => {
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    setIsEndingSession(true);
    isAutoModeRef.current = false;
    setIsAutoMode(false);
    cancelVoiceRef.current();
    speakSessionRef.current += 1;
    if (ttsFallbackTimerRef.current) {
      clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopNeuralAudio();
    streamRef.current?.getTracks().forEach(t => t.stop());
    screenStreamRef.current?.getTracks().forEach(t => t.stop());
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }

    const latestState = interviewStateRef.current;
    if (reason === "time_up" && latestState) {
      const closingMsg = "Our scheduled interview time is up! Thank you for your time today — I'm generating your performance report now.";
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === "ai" && last.content.includes("time is up")) return prev;
        return [...prev, { role: "ai", content: closingMsg }];
      });
    }

    const delayMs = reason === "manual" ? 0 : 1800;
    setTimeout(() => {
      if (latestState) {
        sessionStorage.setItem(`interview_${id}`, JSON.stringify(latestState));
        router.push(`/interview/${id}/report`);
      } else {
        router.push("/dashboard");
      }
    }, delayMs);
  }, [id, router, stopNeuralAudio]);

  // Countdown Timer — starts ONLY after user joins the session, and strictly ends interview at 00:00
  useEffect(() => {
    if (!sessionReady || isEndingSession) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => {
        const next = Math.max(0, t - 1);
        timeLeftRef.current = next;
        if (next === 0) {
          clearInterval(timer);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionReady, isEndingSession]);

  // Hard stop & auto-report when timer hits 00:00
  useEffect(() => {
    if (sessionReady && timeLeft === 0 && !hasEndedRef.current) {
      finishInterview("time_up");
    }
  }, [sessionReady, timeLeft, finishInterview]);

  // Coding round: silently request fullscreen if a user gesture is active; otherwise the slim bar offers 1-click entry.
  useEffect(() => {
    if (phase !== "coding") {
      codingAutoFsRef.current = false;
      codingReadRef.current = null;
      return;
    }
    if (sessionReady && !codingAutoFsRef.current) {
      codingAutoFsRef.current = true;
      void enterInterviewFullscreen({ silent: true });
    }
  }, [phase, sessionReady, enterInterviewFullscreen]);

  // Interview running: keep fullscreen on so browser/OS chrome stays hidden.
  useEffect(() => {
    if (!sessionReady || isEndingSession) return;
    if (sessionFsRef.current) return;
    sessionFsRef.current = true;
    void enterInterviewFullscreen({ silent: true });
  }, [sessionReady, isEndingSession, enterInterviewFullscreen]);

  // 60-second "understand the problem" read phase for each coding question.
  useEffect(() => {
    if (phase !== "coding" || view !== "code" || !interviewState) return;
    const active = getActiveQuestion(interviewState.questionPlan, interviewState.currentQuestionIndex);
    if (!active || (active.type !== "coding" && active.type !== "sql")) return;
    if (codingReadRef.current === active.id) return;
    codingReadRef.current = active.id;
    const startTimer = setTimeout(() => {
      setCodingRead({ qid: active.id, until: Date.now() + 60_000 });
    }, 0);
    const endTimer = setTimeout(() => {
      setCodingRead((current) => (current?.qid === active.id ? null : current));
    }, 60_000);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, view, interviewState?.currentQuestionIndex, interviewState?.questionPlan?.length]);

  // Load configuration from sessionStorage
  useEffect(() => {
    let cancelled = false;

    const loadConfig = () => {
      if (cancelled) return;
      const stored = sessionStorage.getItem(`interview_config_${id}`);
      if (!stored) return;
      try {
        const parsed = JSON.parse(stored);
        setInterviewConfig(parsed);
        const dur = parseInt(parsed.durationMinutes || parsed.duration || "30");
        setTimeLeft(dur * 60);

        // Set default programming language — ALWAYS prefer the candidate's explicit choice
        const topic = (parsed.topic || '').toLowerCase();
        const mode = (parsed.mode || '').toLowerCase();
        let lang = parsed.programmingLanguage ? String(parsed.programmingLanguage).toLowerCase() : '';
        if (!lang) {
          if (topic.includes('sql') || mode === 'sql') lang = 'sql';
          else if (topic.includes('python')) lang = 'python';
          else if (topic.includes('cpp') || topic.includes('c++')) lang = 'cpp';
          else if (topic === 'c' || topic.startsWith('c ') || topic.includes(' c ')) lang = 'c';
          else if (topic.includes('java') && !topic.includes('script')) lang = 'java';
          else if (topic.includes('typescript')) lang = 'typescript';
          else if (topic.includes('golang') || topic === 'go') lang = 'go';
          else if (topic.includes('rust')) lang = 'rust';
          else if (topic.includes('c#') || topic.includes('csharp')) lang = 'csharp';
          else lang = 'javascript';
        }

        setSelectedLanguage(lang);
        if (DEFAULT_CODE_BY_LANG[lang]) {
          setCodeContent(DEFAULT_CODE_BY_LANG[lang]);
        }
      } catch (e) {
        console.error("Config parse error:", e);
      }
    };

    queueMicrotask(loadConfig);
    return () => {
      cancelled = true;
    };
  }, [id]);

  // --- TTS: Neural Backend Voice with Browser Fallback ---

  const fetchNeuralChunk = useCallback(async (text: string): Promise<NeuralSpeechChunk> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch("/api/interview/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Neural TTS HTTP ${res.status}`);
      const contentType = res.headers.get("content-type") || "";
      const words = decodeWordTimings(res.headers.get("x-tts-words"));
      const blob = await res.blob();
      if (!blob.size || (!contentType.includes("audio") && blob.type !== "audio/mpeg")) {
        throw new Error("Neural TTS returned non-audio content");
      }
      return { blob, words };
    } finally {
      clearTimeout(timeout);
    }
  }, []);

  const speak = useCallback((text: string, onComplete?: () => void) => {
    const cleanText = formatTextForSpeech(text);
    const sessionId = ++speakSessionRef.current;
    const isCurrent = () => speakSessionRef.current === sessionId;

    if (ttsFallbackTimerRef.current) {
      clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    stopNeuralAudio();

    if (!cleanText || !isTtsRef.current) {
      // No audible TTS available: still animate the interviewer speaking for a
      // natural duration so the avatar visibly presents the answer.
      setAvatarState("speaking");
      isAiSpeakingRef.current = true;
      const wordCount = cleanText.trim().split(/\s+/).filter(Boolean).length || 1;
      const estimatedMs = Math.min(9000, Math.max(1200, wordCount * 220));
      // Muted TTS: still lip-sync the avatar to a text-timed silent performance.
      avatarSpeech.startSyntheticSpeech(
        cleanText || "Hello, I am ready when you are.",
        estimatedMs
      );
      ttsFallbackTimerRef.current = setTimeout(() => {
        ttsFallbackTimerRef.current = null;
        if (!isCurrent()) return;
        avatarSpeech.endSpeech();
        isAiSpeakingRef.current = false;
        setAvatarState("idle");
        if (onComplete) {
          onComplete();
          return;
        }
        if (isAutoModeRef.current && !isLoadingRef.current) {
          void startVoiceRef.current();
        }
      }, estimatedMs);
      return;
    }

    // Animate immediately (don't wait for the async fetch/playback)
    setAvatarState("speaking");
    isAiSpeakingRef.current = true;
    // Stop recording while AI speaks to avoid echo feedback
    cancelVoiceRef.current();
    let completed = false;

    const handleAllDone = () => {
      if (!isCurrent() || completed) return;
      completed = true;
      avatarSpeech.endSpeech();
      if (ttsWatchdogRef.current) {
        clearTimeout(ttsWatchdogRef.current);
        ttsWatchdogRef.current = null;
      }
      isAiSpeakingRef.current = false;
      setAvatarState("idle");

      // Final message finished (e.g. goodbye) — let the caller close the session.
      if (onComplete) {
        onComplete();
        return;
      }

      // Auto-reactivate Whisper microphone for candidate when AI finishes speaking
      if (isAutoModeRef.current && !isLoadingRef.current) {
        setTimeout(() => {
          if (isAutoModeRef.current && !isLoadingRef.current && !isAiSpeakingRef.current) {
            void startVoiceRef.current();
          }
        }, 350);
      }
    };

    // Browser speechSynthesis fallback (used when the FastAPI neural backend is offline)
    const startBrowserTts = (textToSpeak: string) => {
      if (!isCurrent() || completed) return;
      avatarSpeech.endSpeech();
      if (
        !textToSpeak.trim() ||
        !isTtsRef.current ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        handleAllDone();
        return;
      }

      setVoiceEngine("browser");
      const synth = window.speechSynthesis;
      synth.cancel();
      const chunks = splitTextIntoSpeechChunks(textToSpeak, 210);
      const preferredVoice = pickBestEnglishVoice(synth.getVoices());
      let chunkIndex = 0;

      const speakNextChunk = () => {
        if (!isCurrent() || completed) return;
        if (!isTtsRef.current || chunkIndex >= chunks.length) {
          handleAllDone();
          return;
        }

        const chunk = chunks[chunkIndex];
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = preferredVoice?.lang || "en-US";
        utterance.rate = 0.98; // Slightly measured pace for clear spelling & technical terms
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        if (preferredVoice) utterance.voice = preferredVoice;

        // Safety net: some browsers occasionally never fire onend.
        if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
        const estimateMs = Math.min(30000, Math.max(7000, chunk.length * 110 + 4500));
        ttsWatchdogRef.current = setTimeout(() => {
          ttsWatchdogRef.current = null;
          if (!isCurrent() || completed) return;
          try {
            synth.cancel();
          } catch {
            // ignore
          }
          handleAllDone();
        }, estimateMs);

        utterance.onstart = () => {
          if (!isCurrent() || completed) return;
          isAiSpeakingRef.current = true;
          setAvatarState("speaking");
          // Browser voices do not expose word boundaries; estimate per-chunk
          // timing from the text so the mouth still tracks the sentence.
          const chunkDurationMs = Math.min(30_000, Math.max(900, chunk.length * 68 + 350));
          avatarSpeech.startSyntheticSpeech(chunk, chunkDurationMs);
        };

        utterance.onend = () => {
          if (!isCurrent() || completed) return;
          avatarSpeech.endSpeech();
          if (ttsWatchdogRef.current) {
            clearTimeout(ttsWatchdogRef.current);
            ttsWatchdogRef.current = null;
          }
          chunkIndex += 1;
          if (chunkIndex < chunks.length) {
            speakNextChunk();
          } else {
            handleAllDone();
          }
        };

        utterance.onerror = () => {
          if (!isCurrent() || completed) return;
          avatarSpeech.endSpeech();
          if (ttsWatchdogRef.current) {
            clearTimeout(ttsWatchdogRef.current);
            ttsWatchdogRef.current = null;
          }
          chunkIndex += 1;
          if (!isTtsRef.current || chunkIndex >= chunks.length) {
            handleAllDone();
            return;
          }
          speakNextChunk();
        };

        try {
          if (synth.paused) synth.resume();
          synth.speak(utterance);
        } catch {
          handleAllDone();
        }
      };

      // Slight defer avoids a Chromium quirk where speak() right after cancel() is dropped.
      setTimeout(() => {
        if (isCurrent()) speakNextChunk();
      }, 40);
    };

    const runNeuralTts = async () => {
      const chunks = splitTextIntoSpeechChunks(cleanText, 210);
      let spokenUpTo = -1;
      let nextChunkPromise: Promise<NeuralSpeechChunk> | null = null;

      const playChunk = async (chunk: NeuralSpeechChunk, chunkText: string, estimateMs: number) => {
        if (!isCurrent() || !isTtsRef.current || completed) return;
        // Decode the MP3 once to extract its real loudness envelope, so the
        // mouth follows actual voice amplitude as well as word timings.
        const decode = await avatarSpeech.analyzeAudioBlob(chunk.blob);
        if (!isCurrent() || !isTtsRef.current || completed) return;

        await new Promise<void>((resolve, reject) => {
          if (!isCurrent() || !isTtsRef.current || completed) {
            resolve();
            return;
          }

          const url = URL.createObjectURL(chunk.blob);
          const audio = new Audio(url);
          audio.preload = "auto";
          audioRef.current = audio;
          audioUrlRef.current = url;
          let settled = false;

          const cleanup = () => {
            audio.onended = null;
            audio.onerror = null;
            audio.onplaying = null;
            audio.onpause = null;
            if (audioRef.current === audio) audioRef.current = null;
            if (audioUrlRef.current === url) audioUrlRef.current = null;
            URL.revokeObjectURL(url);
          };

          const settle = (error?: Error) => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            cleanup();
            if (error) reject(error);
            else resolve();
          };

          const watchdog = setTimeout(
            () => settle(new Error("Neural audio playback timed out")),
            estimateMs
          );
          audio.onended = () => settle();
          audio.onerror = () => settle(new Error("Neural audio playback failed"));
          audio.onpause = () => {
            if (!audio.ended) settle();
          };
          audio.onplaying = () => {
            if (!isCurrent() || !isTtsRef.current) return;
            isAiSpeakingRef.current = true;
            setAvatarState("speaking");
          };

          // Start the avatar plan with the exact word timings from the backend
          // and bind it to this audio element's playback clock.
          avatarSpeech.startNeuralChunk({
            text: chunkText,
            words: chunk.words,
            durationMs: decode?.durationMs ?? null,
            audio,
            decode,
          });

          audio.play().catch((err) => {
            settle(err instanceof Error ? err : new Error("Audio playback blocked"));
          });
        });
      };

      try {
        nextChunkPromise = fetchNeuralChunk(chunks[0]);
        for (let i = 0; i < chunks.length; i++) {
          if (!isCurrent() || !isTtsRef.current || completed) return;
          const chunk = await nextChunkPromise!;
          if (!isCurrent() || !isTtsRef.current || completed) return;

          // Prefetch the next sentence while the current one plays.
          const followingPromise =
            i + 1 < chunks.length ? fetchNeuralChunk(chunks[i + 1]) : null;
          if (followingPromise) void followingPromise.catch(() => undefined);

          const estimateMs = Math.min(60000, Math.max(15000, chunks[i].length * 240 + 8000));
          await playChunk(chunk, chunks[i], estimateMs);
          if (!isCurrent() || !isTtsRef.current || completed) return;
          spokenUpTo = i;
          if (i === 0) setVoiceEngine("neural");
          nextChunkPromise = followingPromise;
        }
        if (isCurrent() && !completed) handleAllDone();
      } catch (err) {
        if (!isCurrent() || !isTtsRef.current || completed) return;
        console.warn("Neural voice unavailable, falling back to browser voice:", err);
        stopNeuralAudio();
        const remainingText = chunks.slice(spokenUpTo + 1).join(" ");
        startBrowserTts(remainingText || cleanText);
      }
    };

    void runNeuralTts();
  }, [fetchNeuralChunk, stopNeuralAudio]);

  // --- Send Message (always reads fresh interviewStateRef!) ---

  const sendMessage = useCallback(async (overrideText?: string, options?: { codeContext?: CodeContextInput }) => {
    if (hasEndedRef.current || timeLeftRef.current <= 0) {
      finishInterview("time_up");
      return;
    }

    const content = (overrideText ?? inputValueRef.current).trim();
    if (!content || isLoadingRef.current) return;

    const currentState = interviewStateRef.current;
    if (!currentState) {
      setChatError("Interview session is still initializing — please wait a second and try again.");
      return;
    }

    setInputValue("");
    setChatError(null);
    setIsLoading(true);
    isLoadingRef.current = true;
    setAvatarState("thinking");

    // Cancel speech and stop active listening during API call
    speakSessionRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopNeuralAudio();
    if (ttsFallbackTimerRef.current) {
      clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    isAiSpeakingRef.current = false;
    cancelVoiceRef.current();

    setMessages(prev => [...prev, { role: "user", content }]);

    let aiReplySpoken = false;
    const controller = new AbortController();
    const requestTimeout = setTimeout(() => controller.abort(), 40_000);
    // Attach the candidate's current code workspace during the coding stage so
    // the interviewer always grades and asks about the actual program on screen.
    const activeContextQuestion = getActiveQuestion(
      currentState.questionPlan,
      currentState.currentQuestionIndex
    );
    const inCodingStage =
      currentState.phase === "coding" ||
      activeContextQuestion?.type === "coding" ||
      activeContextQuestion?.type === "sql";
    const autoCodeContext: CodeContextInput | undefined =
      options?.codeContext ??
      (inCodingStage && codeContentRef.current.trim()
        ? {
            questionId: activeContextQuestion?.id,
            language: selectedLanguageRef.current,
            code: codeContentRef.current,
            output: codeOutputRef.current.slice(0, 1500),
            status: codeStatusRef.current === "idle" ? "not run" : codeStatusRef.current,
            submitted: false,
          }
        : undefined);
    try {
      const res = await fetch("/api/interview/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          state: currentState,
          screenContext: screenContextRef.current ?? undefined,
          remainingSeconds: timeLeftRef.current,
          codeContext: autoCodeContext,
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.response && data.state) {
        interviewStateRef.current = data.state;
        setInterviewState(data.state);
        const nextPhase = data.phase || data.state.phase || "introduction";
        setPhase(nextPhase);
        // The workspace only opens for the Coding Test stage; other stages use chat.
        if (nextPhase === "coding") {
          if (currentState.phase !== "coding") {
            setView("code");
            // Coding round: go fullscreen immediately so only the code
            // environment is on screen; sides hide automatically.
            void enterInterviewFullscreen({ silent: true });
          }
        } else {
          setView("chat");
        }
        const activeQ = getActiveQuestion(data.state.questionPlan, data.state.currentQuestionIndex);
        const questionChanged =
          data.state.currentQuestionIndex !== currentState.currentQuestionIndex ||
          nextPhase !== currentState.phase;
        const targetLang =
          activeQ?.type === "sql"
            ? "sql"
            : String(data.state.config?.programmingLanguage || "").toLowerCase();
        if (targetLang && targetLang !== selectedLanguageRef.current && DEFAULT_CODE_BY_LANG[targetLang]) {
          selectedLanguageRef.current = targetLang;
          setSelectedLanguage(targetLang);
          setCodeContent(activeQ ? getStarterTemplateForLanguage(activeQ, targetLang) : DEFAULT_CODE_BY_LANG[targetLang]);
          setCodeOutput(`> Press 'Run Code' to execute your ${targetLang} solution...`);
          setCodeStatus("idle");
        } else if (nextPhase === "coding" && questionChanged && activeQ) {
          const lang = selectedLanguageRef.current;
          setCodeContent(getStarterTemplateForLanguage(activeQ, lang));
          setCodeOutput(`> Press 'Run Code' to execute your ${lang} solution...`);
          setCodeStatus("idle");
        }
        if (data.evaluation) setLastEvaluation(data.evaluation);
        setMessages(prev => [...prev, { role: "ai", content: data.response }]);
        aiReplySpoken = true;
        isLoadingRef.current = false;
        setIsLoading(false);
        if (nextPhase === "done") {
          // Speak the closing goodbye first, then finish and generate the report.
          speak(data.response, () => finishInterview("completed"));
        } else {
          speak(data.response);
        }
      } else {
        setChatError(data.error || "Could not get a response from the AI interviewer. Please try again.");
        setMessages(prev => [...prev, { role: "ai", content: "Sorry, I hit an error processing your last message. Please resend it and I'll jump right back in." }]);
      }
    } catch (err) {
      console.error("Chat send error:", err);
      const timedOut = err instanceof Error && err.name === "AbortError";
      setChatError(
        timedOut
          ? "The AI interviewer took too long to respond. Please resend your answer."
          : "Network error while contacting the AI interviewer."
      );
      setMessages(prev => [
        ...prev,
        {
          role: "ai",
          content: timedOut
            ? "Sorry, that took longer than expected. Could you resend your last message?"
            : "I had a brief connection issue. Could you resend your last message?",
        },
      ]);
    } finally {
      clearTimeout(requestTimeout);
      if (!aiReplySpoken) {
        isLoadingRef.current = false;
        setIsLoading(false);
        setAvatarState("idle");
        if (isAutoModeRef.current) {
          setTimeout(() => {
            if (isAutoModeRef.current && !isAiSpeakingRef.current && !isLoadingRef.current) {
              void startVoiceRef.current();
            }
          }, 500);
        }
      }
    }
  }, [speak, finishInterview, stopNeuralAudio, enterInterviewFullscreen]);

  useEffect(() => { sendMessageRef.current = sendMessage; }, [sendMessage]);

  // Manual Mic Toggle
  const toggleRecording = useCallback(() => {
    if (isRecording) {
      // Stop recording and immediately transcribe with Whisper
      stopVoiceAndSend();
      return;
    }

    if (isAutoMode) {
      // Pause hands-free mode
      setIsAutoMode(false);
      isAutoModeRef.current = false;
      cancelVoiceRef.current();
      setAvatarState("idle");
    } else {
      // Enable hands-free mode and start listening immediately
      setIsAutoMode(true);
      isAutoModeRef.current = true;
      setVoiceError(null);
      if (isAiSpeakingRef.current) {
        stopNeuralAudio();
        window.speechSynthesis?.cancel();
        isAiSpeakingRef.current = false;
      }
      void startVoiceRef.current();
    }
  }, [isAutoMode, isRecording, stopVoiceAndSend, stopNeuralAudio]);

  // --- Initial Interview Startup ---

  // Load the starter template once when a new coding question becomes active.
  // Chat turns return a fresh questionPlan object, so we key on the question id
  // to avoid wiping the candidate's typed code after every interviewer reply.
  const loadedStarterKeyRef = useRef<string>("");
  useEffect(() => {
    if (!interviewState?.questionPlan?.length) return;
    const q = getActiveQuestion(
      interviewState.questionPlan,
      interviewState.currentQuestionIndex
    );
    if (!q) return;
    if (q.type !== "coding" && q.type !== "sql") return;

    const questionKey = `${q.id}:${interviewState.currentQuestionIndex}`;
    if (loadedStarterKeyRef.current === questionKey) return;
    loadedStarterKeyRef.current = questionKey;

    const qLang = q.language ? String(q.language).toLowerCase() : "";
    const targetLang =
      q.type === "sql"
        ? "sql"
        : DEFAULT_CODE_BY_LANG[qLang]
          ? qLang
          : selectedLanguageRef.current;

    if (targetLang !== selectedLanguageRef.current) {
      selectedLanguageRef.current = targetLang;
      setSelectedLanguage(targetLang);
    }
    setCodeContent(getStarterTemplateForLanguage(q, targetLang));
    setCodeStatus("idle");
    setCodeOutput(`> Press 'Run Code' to execute your ${targetLang} solution...`);
    setExecutionMeta(null);
    setSqlTableData(null);
  }, [interviewState?.currentQuestionIndex, interviewState?.questionPlan]);

  const captureScreenFrame = useCallback(async (): Promise<string | null> => {
    const video = screenVideoRef.current;
    if (!video || video.readyState < 2) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(video.videoWidth, 1280);
    canvas.height = Math.min(video.videoHeight, 720);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.split(",")[1] ?? null;
  }, []);

  const startScreenShare = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor" } as MediaTrackConstraints,
        audio: false,
      });
      screenStreamRef.current = stream;
      setScreenShareActive(true);
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      screenVideoRef.current = video;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        setScreenShareActive(false);
        screenStreamRef.current = null;
        screenVideoRef.current = null;
      });
    } catch (err) {
      console.error("Screen share error:", err);
      setCameraError("Screen share was denied. Allow screen sharing to use the coding workspace.");
    }
  }, []);

  const analyzeScreen = useCallback(async () => {
    setIsAnalyzingScreen(true);
    try {
      const b64 = await captureScreenFrame();
      if (!b64) throw new Error("No frame");
      const active = interviewState
        ? getActiveQuestion(
            interviewState.questionPlan,
            interviewState.currentQuestionIndex
          )
        : null;
      const res = await fetch("/api/interview/analyze-screen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: b64,
          topic: (interviewConfig.topic as string) || "Technical",
          currentQuestion: active?.displayText ?? interviewState?.currentQuestion,
        }),
      });
      const data = await res.json();
      if (data.analysis) {
        setLastScreenAnalysis(data.analysis);
        screenContextRef.current = data.analysis;
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            content: `Screen observation:\n${data.analysis}`,
          },
        ]);
        speak(`I reviewed your screen. ${data.analysis.split("\n")[0]}`);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzingScreen(false);
    }
  }, [captureScreenFrame, interviewConfig.topic, interviewState, speak]);

  const beginInterviewSession = useCallback(async () => {
    // Must be triggered from the Start button click to satisfy browser user-gesture rules.
    void enterInterviewFullscreen();
    setShowStartupDialog(false);
    setSessionReady(true);
    if (!isCameraOn) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        });
        streamRef.current = stream;
        setIsCameraOn(true);
        setCameraError(null);
      } catch {
        setCameraError("Camera access denied — you can still continue with mic and chat.");
      }
    }
  }, [isCameraOn, enterInterviewFullscreen]);

  useEffect(() => {
    if (!sessionReady || hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    const init = async () => {
      setIsInitializing(true);
      setChatError(null);
      setAvatarState("thinking");

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
      }

      const controller = new AbortController();
      const requestTimeout = setTimeout(() => controller.abort(), 30_000);
      try {
        const stored = sessionStorage.getItem(`interview_config_${id}`);
        const config = stored ? JSON.parse(stored) : {};

        const res = await fetch("/api/interview/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: config.topic || "Node.js",
            difficulty: config.difficulty || "intermediate",
            durationMinutes: parseInt(config.durationMinutes || config.duration || "30"),
            mode: config.mode || "technical",
            programmingLanguage: config.programmingLanguage,
            resumeText: config.resumeText,
            structuredResume: config.structuredResume,
            jobDescription: config.jobDescription,
            focusSections: config.focusSections,
          }),
          signal: controller.signal,
        });

        const data = await res.json();

        if (res.ok && data.greeting && data.state) {
          interviewStateRef.current = data.state;
          setInterviewState(data.state);
          // Sync auto-detected resume programming language (e.g. Python) into Code Workspace!
          const startLang = data.state.config?.programmingLanguage
            ? String(data.state.config.programmingLanguage).toLowerCase()
            : "";
          if (startLang && DEFAULT_CODE_BY_LANG[startLang]) {
            selectedLanguageRef.current = startLang;
            setSelectedLanguage(startLang);
            const firstQ = getActiveQuestion(data.state.questionPlan, data.state.currentQuestionIndex);
            setCodeContent(firstQ ? getStarterTemplateForLanguage(firstQ, startLang) : DEFAULT_CODE_BY_LANG[startLang]);
          }
          setMessages([{ role: "ai", content: data.greeting }]);
          setPhase(data.state?.phase || "introduction");
          speak(data.greeting);

          // Independent FastAPI validation of the started session (non-blocking).
          setBackendStatus("checking");
          void fetch("/api/interview/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              config: data.state.config,
              state: data.state,
              response: data.greeting,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((result) => setBackendStatus(result?.ok ? "ok" : "unavailable"))
            .catch(() => setBackendStatus("unavailable"));
        } else {
          throw new Error(data.error || "No greeting received");
        }
      } catch (err) {
        console.error("Init error:", err);
        const timedOut = err instanceof Error && err.name === "AbortError";
        setChatError(
          timedOut
            ? "The AI interviewer took too long to start. Please refresh and try again."
            : "Could not initialize AI interviewer session. Please refresh and try again."
        );
      } finally {
        clearTimeout(requestTimeout);
        setIsInitializing(false);
        setAvatarState("idle");
      }
    };

    init();
  }, [sessionReady, id, speak]);

  useEffect(() => {
    return () => {
      speakSessionRef.current += 1;
      if (ttsFallbackTimerRef.current) clearTimeout(ttsFallbackTimerRef.current);
      if (ttsWatchdogRef.current) clearTimeout(ttsWatchdogRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      stopNeuralAudio();
      isAutoModeRef.current = false;
      cancelVoiceRef.current();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
      screenStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [stopNeuralAudio]);

  // Attach camera stream to video tag
  useEffect(() => {
    if (isCameraOn && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [isCameraOn]);

  // Camera Toggle
  const toggleCamera = useCallback(async () => {
    if (isCameraOn) {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setIsCameraOn(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false
        });
        streamRef.current = stream;
        setIsCameraOn(true);
        setCameraError(null);
      } catch (err) {
        console.error("Camera access error:", err);
        setCameraError("Camera access denied or unavailable. Please grant permission in browser settings.");
      }
    }
  }, [isCameraOn]);

  // --- Real Code Execution Sandbox ---

  const runCode = async () => {
    if (!codeContent.trim()) return;
    const requestedLanguage = selectedLanguage;
    setIsCodeRunning(true);
    setCodeStatus("idle");
    setCodeOutput(`> Compiling and executing ${requestedLanguage} in sandbox...`);
    setExecutionMeta(null);
    setSqlTableData(null);

    try {
      const res = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: codeContent,
          language: requestedLanguage,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (data.language && data.language !== requestedLanguage) {
        setCodeStatus("error");
        setCodeOutput(
          `> Language mismatch: requested ${requestedLanguage} but the runner executed ${data.language}. Nothing was faked — please run again.`
        );
        return;
      }
      setExecutionMeta({
        language: data.language ?? requestedLanguage,
        runtime: data.runtime,
        exitCode: typeof data.exitCode === "number" ? data.exitCode : data.exitCode === null ? null : undefined,
        timedOut: Boolean(data.timedOut),
        durationMs: typeof data.durationMs === "number" ? data.durationMs : undefined,
        executionMode: data.executionMode,
      });
      if (!res.ok || data.isError) {
        setCodeStatus("error");
        setCodeOutput(data.output || "Execution failed with error.");
        setSqlTableData(null);
      } else {
        setCodeStatus("success");
        setCodeOutput(data.output || "> Program executed successfully (no output).");
        if (data.tableData) {
          setSqlTableData(data.tableData);
        } else {
          setSqlTableData(null);
        }
      }
    } catch (e) {
      console.error("Run code network error:", e);
      setCodeStatus("error");
      setCodeOutput("> Failed to connect to code execution engine. Please try again.");
    } finally {
      setIsCodeRunning(false);
    }
  };

  // Handle language switch: editor, starter template, question text, label and
  // execution engine all move together to the newly selected language.
  const handleLanguageChange = (lang: string) => {
    const activeQ = interviewStateRef.current
      ? getActiveQuestion(interviewStateRef.current.questionPlan, interviewStateRef.current.currentQuestionIndex)
      : null;
    // SQL questions are fixed to SQL.
    if (activeQ?.type === "sql" && lang !== "sql") return;

    selectedLanguageRef.current = lang;
    setSelectedLanguage(lang);
    setCodeStatus("idle");
    setCodeOutput(`> Press 'Run Code' to execute your ${lang} solution...`);
    setExecutionMeta(null);
    setSqlTableData(null);

    if (activeQ && (activeQ.type === "coding" || activeQ.type === "sql")) {
      const updatedQuestion: PlannedQuestion =
        activeQ.type === "sql"
          ? {
              ...activeQ,
              displayText: formatCodingDisplayTextForLanguage(activeQ.displayText || activeQ.prompt, "sql"),
            }
          : {
              ...activeQ,
              language: lang,
              section: sectionForCodingLanguage(lang),
              starterCode: getStarterTemplateForLanguage(
                { ...activeQ, starterCode: undefined, language: lang },
                lang
              ),
              displayText: formatCodingDisplayTextForLanguage(activeQ.displayText || activeQ.prompt, lang),
            };
      setCodeContent(
        updatedQuestion.starterCode ||
          getStarterTemplateForLanguage(updatedQuestion, lang) ||
          DEFAULT_CODE_BY_LANG[lang] ||
          ""
      );
      setInterviewState((prev) => {
        if (!prev) return null;
        const updated = {
          ...prev,
          config: { ...prev.config, programmingLanguage: lang },
          questionPlan: prev.questionPlan.map((q, idx) =>
            idx === prev.currentQuestionIndex ? updatedQuestion : q
          ),
        };
        interviewStateRef.current = updated;
        return updated;
      });
    } else if (DEFAULT_CODE_BY_LANG[lang]) {
      setCodeContent(DEFAULT_CODE_BY_LANG[lang]);
    }
  };

  // Reset code to current question starter template in the selected language
  const handleResetCode = () => {
    const activeQ = interviewState
      ? getActiveQuestion(interviewState.questionPlan, interviewState.currentQuestionIndex)
      : null;
    setCodeContent(
      activeQ
        ? getStarterTemplateForLanguage(activeQ, selectedLanguage)
        : DEFAULT_CODE_BY_LANG[selectedLanguage] || ""
    );
    setCodeStatus("idle");
    setCodeOutput(`> Press 'Run Code' to execute your ${selectedLanguage} solution...`);
    setExecutionMeta(null);
    setSqlTableData(null);
  };

  // Select a question from the roadmap. Only the currently active coding
  // question can be selected — stages and questions cannot be skipped from the UI.
  const handleSelectQuestion = (index: number) => {
    if (!interviewState?.questionPlan?.[index]) return;
    if (index !== interviewState.currentQuestionIndex) return;
    const q = interviewState.questionPlan[index];
    if (q.type !== "coding" && q.type !== "sql") return;
    const targetLang = q.type === "sql" ? "sql" : selectedLanguage;
    if (q.type === "sql" && selectedLanguage !== "sql") {
      selectedLanguageRef.current = "sql";
      setSelectedLanguage("sql");
    }
    setCodeContent(getStarterTemplateForLanguage(q, targetLang));
  };

  // Ask the interviewer to advance to the next planned question. The engine owns
  // the transition (including stage changes), so we never move the index locally.
  const handleNextQuestion = () => {
    if (!interviewState || isLoading) return;
    sendMessage("I'd like to move on to the next question.");
  };

  // Submit current problem solution — the AI evaluates it first; only a passing
  // evaluation marks the question solved inside the engine.
  const handleSubmitSolution = () => {
    if (!interviewState?.questionPlan) return;
    const currentQ = interviewState.questionPlan[interviewState.currentQuestionIndex];
    if (!currentQ) return;

    const statusText = codeStatus === "idle" ? "not run yet" : codeStatus;
    const msg = `I have finished coding my solution for "${currentQ.title}" in ${selectedLanguage}. Please review my code, run result and complexity, and ask me about my implementation.\n\nExecution Status: ${statusText}\nOutput:\n${codeOutput}`;
    sendMessage(msg, {
      codeContext: {
        questionId: currentQ.id,
        language: selectedLanguage,
        code: codeContent,
        output: codeOutput,
        status: statusText,
        submitted: true,
      },
    });
  };

  // Ask AI interviewer for hint
  const handleAskHint = (question: PlannedQuestion) => {
    const hintMsg = `Could you give me a small guidance hint for "${question.title}" without revealing the entire answer?`;
    sendMessage(hintMsg);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
  const isResumeMode = (interviewConfig.mode as string) === "resume";
  const topicLabel = isResumeMode ? "Resume-Based Interview" : ((interviewConfig.topic as string) || "Node.js");
  const difficultyLabel = isResumeMode ? "Tailored to Resume" : ((interviewConfig.difficulty as string) || "Intermediate");

  const phaseBadgeLabel: Record<string, string> = {
    introduction: "Introduction", greeting: "Introduction", formality: "Introduction", intro: "Introduction", warmup: "Introduction",
    technical: "Technical Questions", main: "Technical Questions",
    coding: "Coding Test",
    system_design: "System Design",
    conclusion: "Final Conclusion", closing: "Final Conclusion",
    done: "Completed"
  };

  return (
    <div className="fixed inset-0 z-10 flex h-dvh max-h-dvh w-full flex-col bg-slate-950 text-slate-100 overflow-hidden select-none">
      <InterviewStartupDialog
        open={showStartupDialog}
        onBegin={beginInterviewSession}
        topic={topicLabel}
      />

      {/* ── Time's Up / Ending Overlay ── */}
      {isEndingSession && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm p-6 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-400 mb-4" />
          <h2 className="text-2xl font-bold text-white">
            {timeLeft === 0 ? "Interview Time Complete" : "Wrapping Up Interview"}
          </h2>
          <p className="text-slate-300 mt-2 max-w-md text-sm">
            Thank you for completing your session. Saving your conversation and generating your performance report...
          </p>
        </div>
      )}

      {/* Invisible hover strip so the hidden top bar can be revealed */}
      {immersiveHidden && (
        <div
          className="fixed top-0 left-0 right-0 h-10 z-30"
          onMouseEnter={() => setHeaderHovered(true)}
        />
      )}

      {/* ── Top Navigation Bar ── auto-hides in fullscreen, reveals on hover */}
      <header
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
        className={`flex shrink-0 items-center justify-between border-b border-slate-800/80 px-4 md:px-6 bg-slate-900/90 backdrop-blur z-20 transition-all duration-300 overflow-hidden ${
          immersiveHidden ? "h-0 border-none py-0" : "h-14"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-blue-400 tracking-wider text-sm md:text-base">VEYRIVO AI</span>
            <span className="text-[10px] bg-blue-950/80 text-blue-300 border border-blue-800/60 px-2 py-0.5 rounded-full font-medium hidden sm:inline-block">LIVE SESSION</span>
          </div>
          <span className="hidden sm:block h-4 w-px bg-slate-700" />
          <h1 className="font-semibold text-xs md:text-sm text-slate-200 truncate max-w-[180px] md:max-w-[260px]">{topicLabel}</h1>
          <span className="rounded-full bg-slate-800 text-blue-300 border border-slate-700 px-2.5 py-0.5 text-[11px] font-medium capitalize hidden md:inline-block shrink-0">
            {phaseBadgeLabel[phase] || phase}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            {!isResumeMode && (
              <span className="text-xs font-medium text-slate-400 capitalize hidden sm:inline-block">{difficultyLabel}</span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={toggleFullscreen}
              className="h-8 text-[11px] border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 gap-1.5"
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
            </Button>
            <span className={`text-xs md:text-sm font-mono font-bold px-2.5 py-1 rounded-md bg-slate-800/80 border border-slate-700 ${timeLeft <= 60 ? "text-red-400 animate-pulse border-red-700 bg-red-950/40" : timeLeft <= 180 ? "text-amber-300 border-amber-700 bg-amber-950/30" : "text-slate-300"}`}>
              ⏱ {formatTime(timeLeft)}
            </span>
          </div>
        </div>
      </header>

      {fullscreenNotice && !codingImmersive && (
        <div className="flex items-center justify-between gap-3 px-4 py-1.5 text-xs bg-amber-950/60 border-b border-amber-700/60 text-amber-200 shrink-0">
          <span>{fullscreenNotice}</span>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={toggleFullscreen}
              className="h-6 text-[11px] border-amber-500/60 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50"
            >
              <Maximize2 className="h-3 w-3 mr-1" /> Enter Fullscreen
            </Button>
            <button
              onClick={() => setFullscreenNotice(null)}
              className="text-amber-300/80 hover:text-amber-100 text-[11px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ── Fixed 5-Stage Progress Stepper ── */}
      {sessionReady && !codingImmersive && <StageStepper phase={phase} />}

      {/* ── Live Timeline Warning Banner ── */}
      {sessionReady && !isEndingSession && !codingImmersive && timeLeft > 0 && timeLeft <= 120 && (
        <div className={`px-4 py-1.5 text-center text-xs font-medium border-b ${
          timeLeft <= 60
            ? "bg-red-950/70 border-red-800 text-red-200"
            : "bg-amber-950/50 border-amber-800/70 text-amber-200"
        }`}>
          {timeLeft <= 60
            ? `Final minute (${formatTime(timeLeft)} left) — wrapping up your interview automatically when time ends.`
            : `${Math.ceil(timeLeft / 60)} minutes remaining — please wrap up your current answer soon.`}
        </div>
      )}

      {/* ── Main Interview Body ── */}
      <main className="flex flex-1 min-h-0 overflow-hidden">

        {/* ─── Left Panel: AI Interviewer Video Avatar ─── */}
        <div className={`${codingImmersive ? "hidden" : "hidden lg:flex"} w-72 xl:w-80 flex-col items-center gap-4 bg-slate-900/40 border-r border-slate-800/80 p-5 shrink-0 overflow-y-auto min-h-0`}>
          <div className="w-full flex flex-col items-center">
            <div className="w-full text-center pb-3 border-b border-slate-800/60 mb-4">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">AI Interviewer</span>
            </div>

            <InterviewAvatar state={displayAvatarState} name="ZenNat" title="Senior HR & Technical Interviewer" />

            {interviewState?.questionPlan && (
              <div className="w-full mt-4">
                <QuestionPanel
                  plan={interviewState.questionPlan}
                  currentIndex={interviewState.currentQuestionIndex}
                  solvedIds={interviewState.solvedQuestionIds ?? []}
                  onSelectQuestion={handleSelectQuestion}
                  onAskHint={handleAskHint}
                />
              </div>
            )}

            {/* Topic & Evaluation Stats */}
            <div className="w-full mt-6 space-y-3 text-xs bg-slate-900/60 rounded-xl p-3 border border-slate-800">
              <div className="flex justify-between items-center text-slate-400">
                <span>Topic</span>
                <span className="font-semibold text-slate-200 truncate max-w-[140px]">{topicLabel}</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>{isResumeMode ? "Mode" : "Difficulty"}</span>
                <span className="font-semibold text-slate-200 capitalize">
                  {isResumeMode
                    ? interviewConfig.jobDescription
                      ? "Resume + JD"
                      : "Resume-Based"
                    : (interviewState?.currentDifficulty || difficultyLabel)}
                </span>
              </div>
              {Boolean(interviewConfig.jobDescription) && (
                <div className="flex justify-between items-center text-slate-400">
                  <span>Job Description</span>
                  <span className="font-semibold text-emerald-400">Grounding active</span>
                </div>
              )}
              <div className="flex justify-between items-center text-slate-400">
                <span>Language</span>
                <span className="font-semibold text-blue-300 uppercase">{selectedLanguage}</span>
              </div>
              <div className="flex justify-between items-center text-slate-400">
                <span>Questions Asked</span>
                <span className="font-semibold text-slate-200">{interviewState?.questionsAsked?.length || 0}</span>
              </div>

              {lastEvaluation && (
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="flex justify-between text-slate-400">
                    <span>Accuracy</span>
                    <span className="font-semibold text-emerald-400">{lastEvaluation.accuracy}/10</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Relevance</span>
                    <span className="font-semibold text-blue-400">{lastEvaluation.relevance}/10</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Completeness</span>
                    <span className="font-semibold text-purple-400">{lastEvaluation.completeness}/10</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="w-full text-center text-[11px] text-slate-500 py-2 border-t border-slate-800/40 space-y-1">
            <div>
              {isTtsEnabled
                ? voiceEngine === "neural"
                  ? "Neural Voice · ZenNat"
                  : voiceEngine === "browser"
                    ? "Browser Voice · Fallback"
                    : "Natural Two-Way Voice Enabled"
                : "AI voice muted"}
            </div>
            <div
              className={
                backendStatus === "ok"
                  ? "text-emerald-500/90"
                  : backendStatus === "unavailable"
                    ? "text-amber-500/80"
                    : "text-slate-500"
              }
            >
              {backendStatus === "ok"
                ? "Backend checks passed"
                : backendStatus === "unavailable"
                  ? "Validation backend offline"
                  : "Checking backend..."}
            </div>
          </div>
        </div>

        {/* ─── Center Panel: Conversation or Code Editor ─── */}
        <div className="flex flex-1 flex-col min-w-0 min-h-0 bg-slate-950">

          {/* View Tab Bar */}
          <div className={`flex h-11 shrink-0 items-center justify-between border-b border-slate-800/80 px-3 bg-slate-900/50 ${codingImmersive ? "hidden" : ""}`}>
            <div className="flex items-center gap-1">
              <Button
                variant={view === "chat" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setView("chat")}
                className={`h-8 text-xs font-medium rounded-lg ${view === "chat" ? "bg-slate-800 text-blue-300" : "text-slate-400 hover:text-slate-200"}`}
              >
                <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                Live Conversation
              </Button>
              <Button
                variant={view === "code" ? "secondary" : "ghost"}
                size="sm"
                disabled={phase !== "coding"}
                title={phase === "coding" ? "Open the coding workspace" : "Code Workspace unlocks during the Coding Test stage"}
                onClick={() => {
                  if (phase !== "coding") return;
                  setView("code");
                  if (!screenShareActive) void startScreenShare();
                }}
                className={`h-8 text-xs font-medium rounded-lg ${view === "code" ? "bg-slate-800 text-blue-300" : "text-slate-400 hover:text-slate-200"} ${phase !== "coding" ? "opacity-40 cursor-not-allowed" : ""}`}
              >
                <Code className="h-3.5 w-3.5 mr-1.5" />
                Code Workspace {phase !== "coding" && <span className="ml-1 text-[10px] opacity-70">(Coding stage)</span>}
              </Button>
            </div>
          </div>

          {/* Chat Mode */}
          {view === "chat" ? (
            <>
              {/* Message Transcript */}
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-6 flex flex-col gap-4"
              >
                {isInitializing ? (
                  <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500 my-auto">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                    <p className="text-sm font-medium">Connecting to AI interviewer...</p>
                    <p className="text-xs opacity-60">Preparing {topicLabel} adaptive interview session</p>
                  </div>
                ) : (
                  messages.map((msg, i) => (
                    <div key={i} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                      {msg.role === "ai" ? (
                        <Image
                          src="/interviewer-zennat-poster.jpg"
                          alt="ZenNat"
                          width={32}
                          height={32}
                          className="h-8 w-8 shrink-0 rounded-full object-cover object-[50%_20%] border border-blue-500/40 ring-2 ring-blue-500/15"
                        />
                      ) : (
                        <div className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold bg-slate-700 text-slate-200">
                          You
                        </div>
                      )}
                      <div className={`max-w-[82%] px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-md
                        ${msg.role === "ai"
                          ? "bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-sm"
                          : "bg-blue-600 text-white rounded-tr-sm"}`}>
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                        {msg.role === "ai" && (
                          <button
                            onClick={() => speak(msg.content)}
                            className="mt-1.5 opacity-40 hover:opacity-100 transition-opacity inline-flex items-center gap-1 text-[11px] text-blue-300"
                            title="Replay speech"
                          >
                            <Volume2 className="h-3 w-3" /> Listen
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {isLoading && (
                  <div className="flex gap-3">
                    <Image
                      src="/interviewer-zennat-poster.jpg"
                      alt="ZenNat"
                      width={32}
                      height={32}
                      className="h-8 w-8 shrink-0 rounded-full object-cover object-[50%_20%] border border-blue-500/40 ring-2 ring-blue-500/15"
                    />
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2 text-slate-400 text-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                      <span className="text-xs font-medium">ZenNat is thinking...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input & Voice Turn Bar */}
              <div className="border-t border-slate-800/80 p-3 md:p-4 bg-slate-900/60 shrink-0">
                {chatError && <p className="text-xs text-red-400 mb-2 px-1">{chatError}</p>}
                {voiceError && <p className="text-xs text-amber-400 mb-2 px-1">{voiceError}</p>}
                {cameraError && <p className="text-xs text-red-400 mb-2 px-1">{cameraError}</p>}

                {/* Turn State Banner + Live Mic Meter */}
                <div className="flex items-center justify-between text-xs font-medium mb-2 px-1 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isTranscribing ? (
                      <span className="flex items-center gap-2 text-cyan-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Transcribing your speech with Whisper AI...
                      </span>
                    ) : isRecording ? (
                      <span className="flex items-center gap-2 text-emerald-400">
                        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                        <span className="truncate">
                          {hasDetectedSpeech
                            ? "Hearing you… pause 2s or click Stop & Send"
                            : "Listening… speak clearly into your mic"}
                        </span>
                        {/* Live Audio Level Bars */}
                        <span className="inline-flex items-end gap-0.5 h-3.5 ml-1" aria-hidden="true">
                          {[0.35, 0.7, 1, 0.65, 0.4].map((weight, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full bg-emerald-400 transition-all duration-75"
                              style={{ height: `${Math.max(3, Math.round(audioLevel * 14 * weight))}px` }}
                            />
                          ))}
                        </span>
                      </span>
                    ) : displayAvatarState === "speaking" ? (
                      <span className="flex items-center gap-2 text-blue-400">
                        <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                        AI is speaking...
                      </span>
                    ) : isLoading ? (
                      <span className="flex items-center gap-2 text-amber-400">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Thinking & preparing response...
                      </span>
                    ) : isAutoMode ? (
                      <span className="flex items-center gap-2 text-slate-400">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        Whisper hands-free voice ready — click mic or speak
                      </span>
                    ) : (
                      <span className="text-slate-500">Manual mode — type or press mic</span>
                    )}
                  </div>

                  {isRecording ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={stopVoiceAndSend}
                      className="h-6 text-[11px] px-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 shrink-0"
                    >
                      <Square className="h-2.5 w-2.5 mr-1 fill-current" />
                      Stop & Send
                    </Button>
                  ) : (
                    <span className="text-[11px] text-slate-500 hidden sm:inline shrink-0">
                      {isAutoMode ? "Groq Whisper STT" : "Press Enter to send"}
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <textarea
                    value={inputValue}
                    onChange={e => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isLoading || isInitializing || isTranscribing || isEndingSession || timeLeft === 0}
                    placeholder={
                      isEndingSession || timeLeft === 0
                        ? "Interview time has ended — generating report..."
                        : isTranscribing
                        ? "Transcribing your voice..."
                        : isRecording
                        ? "Speaking... pause to auto-send or click Stop & Send"
                        : "Type your answer or click the mic to speak..."
                    }
                    className="flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[60px] max-h-[110px] disabled:opacity-50"
                    rows={2}
                  />
                  <Button
                    onClick={() => sendMessage()}
                    disabled={isLoading || isInitializing || isTranscribing || isEndingSession || timeLeft === 0 || !inputValue.trim()}
                    className="h-auto rounded-xl px-3.5 bg-blue-600 hover:bg-blue-500 text-white self-end mb-0.5"
                  >
                    {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="relative flex-1 flex flex-col min-h-0">
              {/* 60-second understand-the-problem read phase */}
              {codingImmersive &&
                codingRead &&
                interviewState &&
                (() => {
                  const active = getActiveQuestion(
                    interviewState.questionPlan,
                    interviewState.currentQuestionIndex
                  );
                  if (!active || codingRead.qid !== active.id) return null;
                  return (
                    <CodingReadOverlay
                      question={active}
                      until={codingRead.until}
                      language={selectedLanguage}
                      onDismiss={() => {
                        setCodingRead(null);
                        if (!isFullscreen) void enterInterviewFullscreen();
                      }}
                    />
                  );
                })()}
              <CodeEditorPanel
                language={selectedLanguage}
                onLanguageChange={handleLanguageChange}
                value={codeContent}
                onChange={setCodeContent}
                onRun={runCode}
                onSubmit={handleSubmitSolution}
                onReset={handleResetCode}
                isRunning={isCodeRunning}
                output={codeOutput}
                codeStatus={codeStatus}
                executionMeta={executionMeta}
                tableData={sqlTableData}
                screenShareActive={screenShareActive}
                onStartScreenShare={startScreenShare}
                onAnalyzeScreen={analyzeScreen}
                isAnalyzing={isAnalyzingScreen}
                activeQuestion={interviewState ? getActiveQuestion(interviewState.questionPlan, interviewState.currentQuestionIndex) : null}
                questionIndex={interviewState?.currentQuestionIndex ?? 0}
                totalQuestions={interviewState?.questionPlan?.length ?? 1}
                onNextQuestion={handleNextQuestion}
                onAskHint={handleAskHint}
              />

              {/* Floating Mini AI Avatar Clone in code mode */}
              {showFloatingAvatar && !codingImmersive && (
                <div className="absolute top-12 right-4 z-20 pointer-events-auto">
                  <div className="p-2 rounded-2xl bg-[#1d1610]/95 backdrop-blur border border-[#5b4128] shadow-2xl shadow-black/50 flex flex-col items-center">
                    <div className="flex items-center justify-between w-full px-1 mb-1">
                      <span className="text-[10px] font-bold text-amber-200/80">AI INTERVIEWER</span>
                      <button
                        onClick={() => setShowFloatingAvatar(false)}
                        className="text-[10px] text-amber-200/50 hover:text-amber-100 ml-2"
                        title="Minimize floating avatar"
                      >
                        ✕
                      </button>
                    </div>
                    <InterviewAvatar state={displayAvatarState} name="ZenNat" compact={true} />
                  </div>
                </div>
              )}
              {codingImmersive && displayAvatarState === "speaking" && (
                <div className="absolute top-12 right-4 z-20 pointer-events-auto animate-in fade-in duration-300">
                  <div className="p-2 rounded-2xl bg-[#1d1610]/95 backdrop-blur border border-[#5b4128] shadow-2xl shadow-black/50 flex flex-col items-center">
                    <div className="flex items-center justify-between w-full px-1 mb-1">
                      <span className="text-[10px] font-bold text-amber-200/80">AI INTERVIEWER</span>
                    </div>
                    <InterviewAvatar state={displayAvatarState} name="ZenNat" compact={true} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ─── Right Panel: Candidate Camera Feed ─── */}
        <div className={`${codingImmersive ? "hidden" : "hidden md:flex"} w-64 xl:w-72 flex-col bg-slate-900/40 border-l border-slate-800/80 shrink-0 min-h-0 overflow-y-auto`}>
          <div className="p-4 border-b border-slate-800/60 bg-slate-900/80">
            <div className="relative aspect-video rounded-xl overflow-hidden bg-black/90 border border-slate-800 shadow-inner flex items-center justify-center">
              {isCameraOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover transform -scale-x-100"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                  <CameraOff className="h-7 w-7 opacity-50" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleCamera}
                    className="text-[11px] h-7 border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    Enable Camera
                  </Button>
                </div>
              )}

              {isCameraOn && (
                <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-black/70 backdrop-blur rounded-full px-2 py-0.5 border border-red-500/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-white text-[9px] font-bold tracking-wider">LIVE</span>
                </div>
              )}
            </div>
            <p className="text-center text-xs font-medium text-slate-400 mt-2.5 uppercase tracking-wider">Candidate Video</p>
          </div>

          <div className="flex-1 p-4 text-xs text-slate-400 space-y-3">
            <p className="font-semibold text-slate-300 uppercase tracking-wider text-[10px]">Live Session Tips</p>
            <ul className="space-y-2 text-slate-400 leading-relaxed text-[11px]">
              <li>• Speak clearly into your microphone</li>
              <li>• Explain your thought process out loud</li>
              <li>• You can run code anytime in the Code Editor</li>
              <li>• Click &quot;Discuss with AI&quot; to review results</li>
            </ul>
          </div>
        </div>
      </main>

      {/* Immersive coding: slim always-visible controls so the room stays usable */}
      {codingImmersive && (
        <div className="fixed top-3 right-3 z-50 flex items-center gap-2">
          {isCameraOn && (
            <span
              className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider px-2 py-1 rounded-md bg-slate-900/90 border border-red-500/40 text-slate-200"
              title="Camera is active in the background"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
              CAM
            </span>
          )}
          {!isFullscreen && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void enterInterviewFullscreen()}
              className="h-7 text-[10px] border-amber-600/70 bg-amber-950/80 text-amber-200 hover:bg-amber-900"
            >
              Fullscreen
            </Button>
          )}
          <span className="text-xs font-mono font-bold px-2 py-1 rounded-md bg-slate-800/80 border border-slate-700 text-slate-300">
            ⏱ {formatTime(timeLeft)}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => finishInterview("manual")}
            className="h-7 text-[10px] border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
          >
            End Interview
          </Button>
        </div>
      )}

      {/* ── Bottom Controls Bar ── */}
      <footer className={`flex h-16 shrink-0 items-center justify-center gap-3 md:gap-5 border-t border-slate-800/80 bg-slate-900/90 backdrop-blur px-4 ${codingImmersive ? "hidden" : ""}`}>
        {/* Speaker / TTS Toggle */}
        <Button
          variant="ghost"
          size="icon"
          className={`h-10 w-10 rounded-full border border-slate-700/80 ${isTtsEnabled ? "bg-slate-800 text-blue-400" : "text-slate-500 hover:text-slate-300"}`}
          onClick={() => {
            setIsTtsEnabled(v => !v);
            if (isTtsEnabled && typeof window !== "undefined") {
              // Muting: invalidate current utterance callbacks and stop immediately.
              speakSessionRef.current += 1;
              if (ttsFallbackTimerRef.current) {
                clearTimeout(ttsFallbackTimerRef.current);
                ttsFallbackTimerRef.current = null;
              }
              if (ttsWatchdogRef.current) {
                clearTimeout(ttsWatchdogRef.current);
                ttsWatchdogRef.current = null;
              }
              isAiSpeakingRef.current = false;
              setAvatarState("idle");
              stopNeuralAudio();
              window.speechSynthesis?.cancel();
            }
          }}
          title={isTtsEnabled ? "Mute AI voice" : "Unmute AI voice"}
        >
          {isTtsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </Button>

        {/* Camera Toggle */}
        <Button
          variant="ghost"
          size="icon"
          className={`h-10 w-10 rounded-full border border-slate-700/80 ${isCameraOn ? "bg-slate-800 text-blue-400" : "text-slate-500 hover:text-slate-300"}`}
          onClick={toggleCamera}
          title={isCameraOn ? "Turn off camera" : "Turn on camera"}
        >
          {isCameraOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
        </Button>

        {/* Microphone / Hands-Free Loop Toggle */}
        <Button
          variant={isAutoMode ? "default" : "secondary"}
          size="icon"
          className={`h-12 w-12 rounded-full transition-all duration-300 ${isAutoMode ? "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30 ring-4 ring-blue-500/20" : "bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700"}`}
          onClick={toggleRecording}
          title={isAutoMode ? "Hands-Free Voice Mode Active (Click to Pause)" : "Enable Hands-Free Voice Mode"}
          disabled={isLoading || isInitializing || isEndingSession || timeLeft === 0}
        >
          {isRecording ? <Mic className="h-5 w-5 animate-pulse text-emerald-300" /> : isAutoMode ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </Button>

        {/* End Interview */}
        <Button
          variant="destructive"
          className="h-10 px-5 rounded-full text-xs font-semibold bg-red-600 hover:bg-red-500 shadow-md shadow-red-900/20"
          onClick={() => finishInterview("manual")}
        >
          <PhoneOff className="h-3.5 w-3.5 mr-2" />
          End Interview
        </Button>
      </footer>
    </div>
  );
}
