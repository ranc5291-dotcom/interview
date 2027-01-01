"use client";

import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { InterviewAvatar } from "./InterviewAvatar";
import { CameraOff, MonitorUp, Sparkles, Video, CheckCircle2, Maximize2 } from "lucide-react";

type Props = {
  open: boolean;
  onBegin: () => void;
  topic: string;
};

export function InterviewStartupDialog({ open, onBegin, topic }: Props) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);

  // Initialize camera preview when dialog opens
  useEffect(() => {
    if (!open) return;

    let mounted = true;
    async function startCameraPreview() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (mounted) {
          previewStreamRef.current = stream;
          if (previewVideoRef.current) {
            previewVideoRef.current.srcObject = stream;
          }
          setCameraActive(true);
          setCameraError(null);
        }
      } catch {
        if (mounted) {
          setCameraActive(false);
          setCameraError("Camera permission was not granted. You can still continue using voice and chat.");
        }
      }
    }

    startCameraPreview();

    return () => {
      mounted = false;
      previewStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [open]);

  const handleJoin = () => {
    // Release preview stream so interview room gets full camera stream
    previewStreamRef.current?.getTracks().forEach((track) => track.stop());
    onBegin();
  };

  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-2xl bg-slate-950 border-slate-800 text-slate-100 p-6 shadow-2xl" showCloseButton={false}>
        <DialogHeader className="text-center sm:text-left space-y-1">
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="h-4 w-4" />
            <span>AI Interview Call · Pre-Flight Check</span>
          </div>
          <DialogTitle className="text-2xl font-bold tracking-tight text-white">
            Ready to interview for {topic}?
          </DialogTitle>
          <DialogDescription className="text-slate-400 text-sm">
            Your AI interviewer clone is waiting for you. Ensure your camera and microphone are ready to simulate a realistic technical interview.
          </DialogDescription>
        </DialogHeader>

        {/* ── Side-by-Side Dual Preview: AI Avatar Clone + Candidate Webcam ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-2">
          {/* AI Avatar Clone Card */}
          <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
            <span className="text-xs font-semibold text-slate-300 mb-2">Interviewer (AI Clone)</span>
            <InterviewAvatar state="idle" name="ZenNat" compact />
          </div>

          {/* Candidate Camera Preview */}
          <div className="flex flex-col items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800 relative overflow-hidden">
            <span className="text-xs font-semibold text-slate-300 mb-2 w-full text-center">
              Your Video (Candidate)
            </span>

            <div className="relative w-full h-32 rounded-lg overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
              {cameraActive ? (
                <video
                  ref={previewVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
              ) : (
                <div className="flex flex-col items-center text-slate-500 text-xs p-2 text-center">
                  <CameraOff className="h-6 w-6 mb-1 text-slate-600" />
                  <span>{cameraError ? "Camera unavailable" : "Detecting camera..."}</span>
                </div>
              )}

              <div className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur text-[10px] text-slate-300 flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${cameraActive ? "bg-emerald-500" : "bg-red-500"}`} />
                <span>{cameraActive ? "Camera Ready" : "Off"}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-2 w-full justify-center text-xs text-slate-400">
              <span className="flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Mic Ready
              </span>
              <span>·</span>
              <span className="text-blue-400">Screen Sharing Ready</span>
            </div>
          </div>
        </div>

        {/* Interview Guidelines */}
        <div className="bg-slate-900/50 rounded-lg p-3 border border-slate-800/80 text-xs text-slate-300 space-y-1.5">
          <div className="flex items-center gap-2">
            <Video className="h-3.5 w-3.5 text-blue-400 shrink-0" />
            <span>AI Avatar Clone asks questions verbally & listens via your microphone.</span>
          </div>
          <div className="flex items-center gap-2">
            <MonitorUp className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>Interactive Code Workspace: Screen sharing & live proctoring active (copy/paste disabled).</span>
          </div>
          <div className="flex items-center gap-2">
            <Maximize2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>The interview starts in fullscreen mode automatically (a Fullscreen button stays available in the top bar).</span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 mt-2">
          <Button
            size="lg"
            className="w-full rounded-full h-11 text-base font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/20"
            onClick={handleJoin}
          >
            Start Interview Call Now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
