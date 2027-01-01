import type { SpeechWordTiming } from "./visemes";

/**
 * Decode the base64 JSON word-timing header returned by `/api/interview/tts`.
 * The header is produced by the FastAPI backend from edge-tts WordBoundary
 * events, so offsets align with the exact rendered MP3.
 */
export function decodeWordTimings(headerValue: string | null | undefined): SpeechWordTiming[] {
  if (!headerValue) return [];
  try {
    let base64 = headerValue.trim();
    // Tolerate URL-safe base64 and values wrapped in quotes.
    base64 = base64.replace(/^"+|"+$/g, "").replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) base64 += "=";
    const binary = globalThis.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed)) return [];
    const words: SpeechWordTiming[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const text = typeof record.text === "string" ? record.text.trim() : "";
      const offsetMs = Number(record.offsetMs);
      const durationMs = Number(record.durationMs);
      if (!text || !Number.isFinite(offsetMs) || !Number.isFinite(durationMs)) continue;
      words.push({
        text,
        offsetMs: Math.max(0, offsetMs),
        durationMs: Math.max(20, durationMs),
      });
    }
    return words.sort((a, b) => a.offsetMs - b.offsetMs);
  } catch {
    return [];
  }
}
