// AI Provider abstraction - allows swapping providers in the future

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type AIReasoningEffort = 'low' | 'medium' | 'high';

export interface AICompletionOptions {
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  /** Optional reasoning depth hint for reasoning-capable models. */
  reasoningEffort?: AIReasoningEffort;
}

export interface AICompletionResult {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AIProvider {
  complete(options: AICompletionOptions): Promise<AICompletionResult>;
  name: string;
}
