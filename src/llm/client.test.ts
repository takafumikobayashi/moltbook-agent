import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createLLMClient, createLLMClientFromEnv } from './client.js';

// Anthropic SDKをモック
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: class MockAnthropic {
      messages = {
        create: vi.fn().mockResolvedValue({
          content: [{ type: 'text', text: 'Anthropic response' }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 20 },
        }),
      };
    },
  };
});

// OpenAI SDKをモック
vi.mock('openai', () => {
  return {
    default: class MockOpenAI {
      chat = {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [
              {
                message: { content: 'OpenAI response' },
                finish_reason: 'stop',
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 20 },
          }),
        },
      };
    },
  };
});

describe('LLM Client', () => {
  describe('createLLMClient', () => {
    it('should create an Anthropic client', () => {
      const client = createLLMClient({
        provider: 'anthropic',
        apiKey: 'test-key',
      });
      expect(client).toBeDefined();
      expect(client.chat).toBeDefined();
    });

    it('should create an OpenAI client', () => {
      const client = createLLMClient({
        provider: 'openai',
        apiKey: 'test-key',
      });
      expect(client).toBeDefined();
      expect(client.chat).toBeDefined();
    });

    it('should throw for unsupported provider', () => {
      expect(() =>
        createLLMClient({
          provider: 'unsupported' as 'openai',
          apiKey: 'test-key',
        })
      ).toThrow('Unsupported LLM provider');
    });
  });

  describe('Anthropic client', () => {
    it('should send chat request correctly', async () => {
      const client = createLLMClient({
        provider: 'anthropic',
        apiKey: 'test-key',
      });

      const response = await client.chat({
        messages: [
          { role: 'system', content: 'You are helpful.' },
          { role: 'user', content: 'Hello' },
        ],
      });

      expect(response.content).toBe('Anthropic response');
      expect(response.finishReason).toBe('end_turn');
      expect(response.usage?.inputTokens).toBe(10);
      expect(response.usage?.outputTokens).toBe(20);
    });
  });

  describe('OpenAI client', () => {
    it('should send chat request correctly', async () => {
      const client = createLLMClient({
        provider: 'openai',
        apiKey: 'test-key',
      });

      const response = await client.chat({
        messages: [
          { role: 'system', content: 'You are helpful.' },
          { role: 'user', content: 'Hello' },
        ],
      });

      expect(response.content).toBe('OpenAI response');
      expect(response.finishReason).toBe('stop');
      expect(response.usage?.inputTokens).toBe(10);
      expect(response.usage?.outputTokens).toBe(20);
    });
  });

  describe('createLLMClientFromEnv', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      vi.resetModules();
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should create Anthropic client when LLM_PROVIDER is anthropic', () => {
      process.env.LLM_PROVIDER = 'anthropic';
      process.env.ANTHROPIC_API_KEY = 'test-anthropic-key';

      const client = createLLMClientFromEnv();
      expect(client).toBeDefined();
    });

    it('should create OpenAI client when LLM_PROVIDER is openai', () => {
      process.env.LLM_PROVIDER = 'openai';
      process.env.OPENAI_API_KEY = 'test-openai-key';

      const client = createLLMClientFromEnv();
      expect(client).toBeDefined();
    });

    it('should default to Anthropic when LLM_PROVIDER is not set', () => {
      delete process.env.LLM_PROVIDER;
      process.env.ANTHROPIC_API_KEY = 'test-anthropic-key';

      const client = createLLMClientFromEnv();
      expect(client).toBeDefined();
    });

    it('should throw when Anthropic API key is missing', () => {
      process.env.LLM_PROVIDER = 'anthropic';
      delete process.env.ANTHROPIC_API_KEY;

      expect(() => createLLMClientFromEnv()).toThrow('ANTHROPIC_API_KEY is required');
    });

    it('should throw when OpenAI API key is missing', () => {
      process.env.LLM_PROVIDER = 'openai';
      delete process.env.OPENAI_API_KEY;

      expect(() => createLLMClientFromEnv()).toThrow('OPENAI_API_KEY is required');
    });
  });
});
