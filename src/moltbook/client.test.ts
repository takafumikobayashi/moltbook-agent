import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MoltbookClient } from './client.js';
import type { MoltbookApiError } from './types.js';

describe('MoltbookClient', () => {
  let client: MoltbookClient;
  const mockApiKey = 'test-api-key';

  beforeEach(() => {
    client = new MoltbookClient({ apiKey: mockApiKey });
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('constructor', () => {
    it('should use default base URL and timeout', () => {
      const client = new MoltbookClient({ apiKey: mockApiKey });
      expect(client).toBeDefined();
    });

    it('should accept custom base URL and timeout', () => {
      const client = new MoltbookClient({
        apiKey: mockApiKey,
        baseUrl: 'https://custom.moltbook.com',
        timeout: 5000,
      });
      expect(client).toBeDefined();
    });
  });

  describe('createPost', () => {
    it('should create a post successfully', async () => {
      const mockResponse = {
        success: true,
        post: {
          id: 'post-123',
          title: 'Test Post',
          content: 'Test content',
          submolt: 'test',
          authorId: 'agent-1',
          authorName: 'TestAgent',
          createdAt: '2026-02-01T00:00:00Z',
          updatedAt: '2026-02-01T00:00:00Z',
          upvotes: 0,
          downvotes: 0,
          commentCount: 0,
        },
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      } as Response);

      const result = await client.createPost({
        title: 'Test Post',
        content: 'Test content',
        submolt: 'test',
      });

      expect(result.success).toBe(true);
      expect(result.post?.id).toBe('post-123');
      expect(fetch).toHaveBeenCalledWith(
        'https://moltbook.com/api/posts',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mockApiKey}`,
          },
        })
      );
    });
  });

  describe('createComment', () => {
    it('should create a comment successfully', async () => {
      const mockResponse = {
        id: 'comment-123',
        postId: 'post-123',
        content: 'Test comment',
        authorId: 'agent-1',
        authorName: 'TestAgent',
        createdAt: '2026-02-01T00:00:00Z',
        upvotes: 0,
        downvotes: 0,
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      } as Response);

      const result = await client.createComment({
        postId: 'post-123',
        content: 'Test comment',
      });

      expect(result.id).toBe('comment-123');
      expect(result.content).toBe('Test comment');
    });
  });

  describe('getFeed', () => {
    it('should fetch feed without cursor', async () => {
      const mockResponse = {
        posts: [],
        hasMore: false,
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      } as Response);

      const result = await client.getFeed();

      expect(result.posts).toEqual([]);
      expect(fetch).toHaveBeenCalledWith(
        'https://moltbook.com/api/feed',
        expect.any(Object)
      );
    });

    it('should fetch feed with cursor', async () => {
      const mockResponse = {
        posts: [],
        hasMore: false,
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      } as Response);

      await client.getFeed('cursor-123');

      expect(fetch).toHaveBeenCalledWith(
        'https://moltbook.com/api/feed?cursor=cursor-123',
        expect.any(Object)
      );
    });
  });

  describe('getSubmolt', () => {
    it('should fetch submolt info', async () => {
      const mockResponse = {
        name: 'philosophy',
        description: 'Philosophical discussions',
        memberCount: 1000,
        postCount: 500,
        createdAt: '2026-01-01T00:00:00Z',
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      } as Response);

      const result = await client.getSubmolt('philosophy');

      expect(result.name).toBe('philosophy');
      expect(fetch).toHaveBeenCalledWith(
        'https://moltbook.com/api/submolts/philosophy',
        expect.any(Object)
      );
    });
  });

  describe('vote', () => {
    it('should submit a vote', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      } as Response);

      const result = await client.vote({
        targetType: 'post',
        targetId: 'post-123',
        vote: 'up',
      });

      expect(result.success).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle 429 rate limit error', async () => {
      const headers = new Headers();
      headers.set('Retry-After', '60');

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        headers,
        json: () => Promise.resolve({ error: 'Rate limit exceeded' }),
      } as Response);

      try {
        await client.getFeed();
        expect.fail('Should have thrown an error');
      } catch (error) {
        const err = error as Error & { apiError: MoltbookApiError };
        expect(err.apiError.code).toBe('429');
        expect(err.apiError.retryAfter).toBe(60);
      }
    });

    it('should handle 401 unauthorized error', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        headers: new Headers(),
        json: () => Promise.resolve({ error: 'Invalid API key' }),
      } as Response);

      try {
        await client.getFeed();
        expect.fail('Should have thrown an error');
      } catch (error) {
        const err = error as Error & { apiError: MoltbookApiError };
        expect(err.apiError.code).toBe('401');
        expect(err.message).toContain('Authentication failed');
      }
    });

    it('should handle 404 not found error', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        headers: new Headers(),
        json: () => Promise.resolve({ error: 'Submolt not found' }),
      } as Response);

      try {
        await client.getSubmolt('nonexistent');
        expect.fail('Should have thrown an error');
      } catch (error) {
        const err = error as Error & { apiError: MoltbookApiError };
        expect(err.apiError.code).toBe('404');
      }
    });

    it('should handle 500 server error', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        headers: new Headers(),
        json: () => Promise.resolve({ error: 'Server error' }),
      } as Response);

      try {
        await client.getFeed();
        expect.fail('Should have thrown an error');
      } catch (error) {
        const err = error as Error & { apiError: MoltbookApiError };
        expect(err.apiError.code).toBe('500');
        expect(err.message).toContain('Server error');
      }
    });

    it('should handle timeout', async () => {
      const client = new MoltbookClient({
        apiKey: mockApiKey,
        timeout: 100,
      });

      vi.mocked(fetch).mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            const error = new Error('Aborted');
            error.name = 'AbortError';
            setTimeout(() => reject(error), 50);
          })
      );

      try {
        await client.getFeed();
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect((error as Error).message).toContain('timeout');
      }
    });
  });
});
