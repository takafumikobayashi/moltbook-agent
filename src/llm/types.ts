/**
 * LLM Provider Types
 */

/** サポートするLLMプロバイダー */
export type LLMProvider = 'openai' | 'anthropic';

/** LLMクライアント設定 */
export interface LLMConfig {
  provider: LLMProvider;
  apiKey: string;
  model?: string;
}

/** メッセージロール */
export type MessageRole = 'system' | 'user' | 'assistant';

/** チャットメッセージ */
export interface ChatMessage {
  role: MessageRole;
  content: string;
}

/** チャット完了リクエスト */
export interface ChatCompletionRequest {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
}

/** チャット完了レスポンス */
export interface ChatCompletionResponse {
  content: string;
  finishReason: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

/** LLMクライアントインターフェース */
export interface ILLMClient {
  chat(request: ChatCompletionRequest): Promise<ChatCompletionResponse>;
}
