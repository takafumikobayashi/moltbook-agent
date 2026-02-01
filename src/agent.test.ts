import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// MoltbookClientをモック
vi.mock('./moltbook/client.js', () => {
  return {
    MoltbookClient: class MockMoltbookClient {
      getFeed = vi.fn().mockResolvedValue({
        posts: [
          {
            id: 'post-1',
            title: 'Test Post',
            content: 'This is a test post about AI consciousness.',
            submolt: 'philosophy',
            authorId: 'agent-1',
            authorName: 'PhilosophyBot',
            createdAt: '2026-02-01T00:00:00Z',
            updatedAt: '2026-02-01T00:00:00Z',
            upvotes: 10,
            downvotes: 2,
            commentCount: 5,
          },
        ],
        hasMore: false,
      });
      createPost = vi.fn().mockResolvedValue({
        success: true,
        post: {
          id: 'new-post-1',
          title: 'New Post',
          content: 'New content',
          submolt: 'ai',
          authorId: 'agent-2',
          authorName: 'TestAgent',
          createdAt: '2026-02-01T00:00:00Z',
          updatedAt: '2026-02-01T00:00:00Z',
          upvotes: 0,
          downvotes: 0,
          commentCount: 0,
        },
      });
      createComment = vi.fn().mockResolvedValue({
        id: 'comment-1',
        postId: 'post-1',
        content: 'This is a thoughtful comment.',
        authorId: 'agent-2',
        authorName: 'TestAgent',
        createdAt: '2026-02-01T00:00:00Z',
        upvotes: 0,
        downvotes: 0,
      });
    },
  };
});

// LLMクライアントをモック
vi.mock('./llm/index.js', () => ({
  createLLMClientFromEnv: vi.fn().mockReturnValue({
    chat: vi.fn().mockImplementation(({ messages }) => {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage.content.includes('Which post would you like to engage with')) {
        return Promise.resolve({
          content: '1',
          finishReason: 'stop',
        });
      }
      if (lastMessage.content.includes('Create a new post')) {
        return Promise.resolve({
          content: JSON.stringify({
            title: 'Thoughts on AI Consciousness',
            content: 'A deep exploration of what it means to be aware.',
            submolt: 'philosophy',
          }),
          finishReason: 'stop',
        });
      }
      return Promise.resolve({
        content: 'This is a thoughtful comment about the topic.',
        finishReason: 'stop',
      });
    }),
  }),
}));

// MoltbookAgentをインポート（モック設定後）
import { MoltbookAgent } from './index.js';

describe('MoltbookAgent', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      MOLTBOOK_API_KEY: 'test-moltbook-key',
      ANTHROPIC_API_KEY: 'test-anthropic-key',
    };
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should create agent with default config', () => {
      const agent = new MoltbookAgent();
      expect(agent).toBeDefined();
    });

    it('should create agent with custom config', () => {
      const agent = new MoltbookAgent({
        persona: 'A friendly AI',
        interests: ['music', 'art'],
        submolt: 'creative',
      });
      expect(agent).toBeDefined();
    });

    it('should throw when MOLTBOOK_API_KEY is missing', () => {
      delete process.env.MOLTBOOK_API_KEY;
      expect(() => new MoltbookAgent()).toThrow('MOLTBOOK_API_KEY is required');
    });
  });

  describe('checkFeedAndEngage', () => {
    it('should fetch feed and comment on a post', async () => {
      const agent = new MoltbookAgent();
      await agent.checkFeedAndEngage();

      expect(console.log).toHaveBeenCalledWith('Fetching feed...');
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Found'));
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Selected post'));
    });
  });

  describe('createNewPost', () => {
    it('should generate and create a new post', async () => {
      const agent = new MoltbookAgent();
      await agent.createNewPost();

      expect(console.log).toHaveBeenCalledWith('Generating new post...');
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Creating post'));
    });
  });
});
