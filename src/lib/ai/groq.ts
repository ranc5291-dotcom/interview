// Groq implementation of the AIProvider interface
// Server-side only — GROQ_API_KEY is never exposed to the client.

import Groq from 'groq-sdk';
import type { AIProvider, AICompletionOptions, AICompletionResult } from './provider';

let groqClient: Groq | null = null;

// Fail fast instead of hanging when Groq is slow or rate-limited. The engine has
// deterministic fallbacks, so a bounded timeout always beats a frozen spinner.
const CHAT_TIMEOUT_MS = 12_000;
const AUDIO_TIMEOUT_MS = 25_000;
const VISION_TIMEOUT_MS = 15_000;

function getGroqClient(): Groq {
  if (!groqClient) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error('GROQ_API_KEY environment variable is not set');
    }
    // maxRetries: 0 — we handle fallback ourselves by switching models immediately
    // instead of waiting through the SDK's exponential backoff (which caused the UI
    // to sit on "Interviewer is thinking..." during rate limits).
    groqClient = new Groq({ apiKey, maxRetries: 0, timeout: CHAT_TIMEOUT_MS });
  }
  return groqClient;
}

// Verified active on this API key (smartest first, then fastest fallbacks).
const MODEL_FALLBACK_CHAIN = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
];

const WHISPER_MODEL_CHAIN = [
  'whisper-large-v3-turbo',
  'whisper-large-v3',
];

const VISION_MODEL_CHAIN = [
  'llama-3.2-11b-vision-preview',
  'llama-3.2-90b-vision-preview',
];

function errorStatus(err: unknown): number | null {
  return err && typeof err === 'object' && 'status' in err
    ? (err as { status?: number }).status ?? null
    : null;
}

function isRetryableError(err: unknown, status: number | null): boolean {
  if (status === 404 || status === 400 || status === 408 || status === 429) return true;
  if (status !== null && status >= 500) return true;
  if (err && typeof err === 'object' && 'name' in err) {
    const name = String((err as { name?: string }).name ?? '');
    if (/Timeout|Connection|APIConnection|Abort/i.test(name)) return true;
  }
  return false;
}

function errorMessage(err: unknown): string {
  const e = err as { error?: { error?: { message?: string } }; message?: string };
  return e?.error?.error?.message ?? e?.message ?? 'unavailable';
}

export class GroqProvider implements AIProvider {
  name = 'groq';
  private model: string = MODEL_FALLBACK_CHAIN[0];

  async complete(options: AICompletionOptions): Promise<AICompletionResult> {
    const client = getGroqClient();
    const modelsToTry = [this.model, ...MODEL_FALLBACK_CHAIN.filter((m) => m !== this.model)];

    let lastError: unknown;

    for (const model of modelsToTry) {
      try {
        // Reasoning models (gpt-oss-*) consume completion tokens on internal thinking,
        // so give them headroom while keeping low-effort turns fast.
        const isReasoningModel = model.includes('gpt-oss');
        const requestedMaxTokens = options.maxTokens ?? 1024;
        const reasoningPad =
          options.reasoningEffort === 'high'
            ? 1500
            : options.reasoningEffort === 'medium'
            ? 900
            : 500;
        const maxTokens = isReasoningModel
          ? Math.max(requestedMaxTokens + reasoningPad, 1200)
          : requestedMaxTokens;

        const response = await client.chat.completions.create(
          {
            model,
            messages: options.messages,
            temperature: options.temperature ?? 0.7,
            max_completion_tokens: maxTokens,
            response_format: options.jsonMode ? { type: 'json_object' } : undefined,
            ...(isReasoningModel && options.reasoningEffort
              ? { reasoning_effort: options.reasoningEffort }
              : {}),
          },
          { timeout: CHAT_TIMEOUT_MS, maxRetries: 0 }
        );

        const choice = response.choices[0];
        const content = choice?.message?.content?.trim();
        if (!content) {
          console.warn(`[Groq] Model "${model}" returned empty content (finish=${choice?.finish_reason})`);
          lastError = new Error('Empty response from Groq');
          continue;
        }

        if (this.model !== model) {
          console.log(`[Groq] Using model: ${model}`);
          this.model = model;
        }

        return {
          content,
          usage: response.usage
            ? {
                promptTokens: response.usage.prompt_tokens,
                completionTokens: response.usage.completion_tokens,
                totalTokens: response.usage.total_tokens,
              }
            : undefined,
        };
      } catch (err: unknown) {
        const status = errorStatus(err);

        if (status === 401) {
          console.error('[Groq] Invalid API key. Check GROQ_API_KEY in .env.local');
          throw new Error('Invalid Groq API key. Please check your .env.local file.');
        }

        if (isRetryableError(err, status)) {
          console.warn(
            `[Groq] Model "${model}" failed (${status ?? 'network/timeout'}): ${errorMessage(err).slice(0, 140)}`
          );
          lastError = err;
          continue;
        }

        throw err;
      }
    }

    console.error('[Groq] All models failed. Check https://console.groq.com/keys');
    throw lastError ?? new Error('All Groq models failed');
  }
}

export const groqProvider = new GroqProvider();

export async function groqTranscribeAudio(options: {
  file: File;
  prompt?: string;
  language?: string;
}): Promise<string> {
  const client = getGroqClient();
  let lastError: unknown;

  for (const model of WHISPER_MODEL_CHAIN) {
    try {
      const transcription = await client.audio.transcriptions.create(
        {
          file: options.file,
          model,
          language: options.language || 'en',
          prompt: options.prompt,
          response_format: 'json',
          temperature: 0,
        },
        { timeout: AUDIO_TIMEOUT_MS, maxRetries: 0 }
      );
      return (transcription.text || '').trim();
    } catch (err: unknown) {
      lastError = err;
      const status = errorStatus(err);
      console.warn(`[Groq Whisper] Model "${model}" (${status ?? 'err'}) failed`);
      if (status === 401) {
        throw new Error('Invalid Groq API key. Please check your .env.local file.');
      }
    }
  }

  throw lastError ?? new Error('Audio transcription failed');
}

export async function groqAnalyzeImage(options: {
  imageBase64: string;
  mimeType?: string;
  prompt: string;
}): Promise<string> {
  const client = getGroqClient();
  const mime = options.mimeType || 'image/jpeg';
  const dataUrl = `data:${mime};base64,${options.imageBase64}`;

  let lastError: unknown;
  for (const model of VISION_MODEL_CHAIN) {
    try {
      const response = await client.chat.completions.create(
        {
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: options.prompt },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          temperature: 0.2,
          max_tokens: 700,
        },
        { timeout: VISION_TIMEOUT_MS, maxRetries: 0 }
      );
      const text = response.choices[0]?.message?.content;
      if (text) return text.trim();
      throw new Error('Empty vision response');
    } catch (err) {
      lastError = err;
      console.warn(`[Groq Vision] model ${model} failed`, err);
    }
  }
  throw lastError ?? new Error('Vision analysis failed');
}
