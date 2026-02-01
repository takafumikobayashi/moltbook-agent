/**
 * LLM Client
 * Unified interface for OpenAI and Anthropic APIs
 */

import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type {
  LLMConfig,
  ILLMClient,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatMessage,
} from './types.js';

const DEFAULT_MAX_TOKENS = 1024;
const DEFAULT_TEMPERATURE = 0.7;

/** OpenAI用のデフォルトモデル */
const DEFAULT_OPENAI_MODEL = 'gpt-4o';

/** Anthropic用のデフォルトモデル */
const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-20250514';

/**
 * Anthropic Claude クライアント
 */
class AnthropicClient implements ILLMClient {
  private client: Anthropic;
  private model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new Anthropic({ apiKey });
    this.model = model ?? DEFAULT_ANTHROPIC_MODEL;
  }

  async chat(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    // システムメッセージを分離
    const systemMessage = request.messages.find((m) => m.role === 'system');
    const otherMessages = request.messages.filter((m) => m.role !== 'system');

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
      temperature: request.temperature ?? DEFAULT_TEMPERATURE,
      system: systemMessage?.content,
      messages: otherMessages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    });

    const textContent = response.content.find((c) => c.type === 'text');
    const content = textContent?.type === 'text' ? textContent.text : '';

    return {
      content,
      finishReason: response.stop_reason ?? 'unknown',
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }
}

/**
 * OpenAI クライアント
 */
class OpenAIClient implements ILLMClient {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model?: string) {
    this.client = new OpenAI({ apiKey });
    this.model = model ?? DEFAULT_OPENAI_MODEL;
  }

  async chat(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
      temperature: request.temperature ?? DEFAULT_TEMPERATURE,
      messages: request.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const choice = response.choices[0];

    return {
      content: choice?.message?.content ?? '',
      finishReason: choice?.finish_reason ?? 'unknown',
      usage: response.usage
        ? {
            inputTokens: response.usage.prompt_tokens,
            outputTokens: response.usage.completion_tokens,
          }
        : undefined,
    };
  }
}

/**
 * LLMクライアントを作成
 */
export function createLLMClient(config: LLMConfig): ILLMClient {
  switch (config.provider) {
    case 'anthropic':
      return new AnthropicClient(config.apiKey, config.model);
    case 'openai':
      return new OpenAIClient(config.apiKey, config.model);
    default:
      throw new Error(`Unsupported LLM provider: ${config.provider}`);
  }
}

/**
 * 環境変数からLLMクライアントを作成
 */
export function createLLMClientFromEnv(): ILLMClient {
  const provider = (process.env.LLM_PROVIDER ?? 'anthropic') as 'openai' | 'anthropic';

  let apiKey: string;
  if (provider === 'anthropic') {
    apiKey = process.env.ANTHROPIC_API_KEY ?? '';
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is required when using Anthropic provider');
    }
  } else {
    apiKey = process.env.OPENAI_API_KEY ?? '';
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is required when using OpenAI provider');
    }
  }

  return createLLMClient({
    provider,
    apiKey,
    model: process.env.LLM_MODEL,
  });
}

export type { ChatMessage, ChatCompletionRequest, ChatCompletionResponse };
