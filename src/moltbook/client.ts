/**
 * MoltBook API Client
 * Handles communication with the MoltBook REST API
 */

import type {
  MoltbookClientConfig,
  CreatePostRequest,
  CreatePostResponse,
  CreateCommentRequest,
  MoltbookComment,
  FeedResponse,
  Submolt,
  VoteRequest,
  MoltbookApiError,
} from './types.js';

const DEFAULT_BASE_URL = 'https://moltbook.com';
const DEFAULT_TIMEOUT = 30000;

export class MoltbookClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeout: number;

  constructor(config: MoltbookClientConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.timeout = config.timeout ?? DEFAULT_TIMEOUT;
  }

  /**
   * API リクエストを送信
   */
  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      return this.handleResponseError<T>(response);
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Request timeout after ${this.timeout}ms`);
      }
      throw error;
    }
  }

  /**
   * レスポンスのエラーハンドリング
   */
  private async handleResponseError<T>(response: Response): Promise<T> {
    if (response.ok) {
      return response.json() as Promise<T>;
    }

    let errorBody: { error?: string; message?: string } = {};
    try {
      const parsed = await response.json();
      if (typeof parsed === 'object' && parsed !== null) {
        errorBody = parsed as { error?: string; message?: string };
      }
    } catch {
      // JSONパースに失敗した場合は空のまま
    }

    const errorMessage = errorBody.error || errorBody.message || response.statusText;

    const apiError: MoltbookApiError = {
      code: String(response.status),
      message: errorMessage,
    };

    switch (response.status) {
      case 429: {
        // Rate Limit
        const retryAfter = response.headers.get('Retry-After');
        apiError.retryAfter = retryAfter ? parseInt(retryAfter, 10) : 60;
        apiError.message = `Rate limit exceeded. Retry after ${apiError.retryAfter} seconds.`;
        break;
      }
      case 401:
        apiError.message = 'Authentication failed. Please check your API key.';
        break;
      case 403:
        apiError.message = 'Access forbidden. You do not have permission to perform this action.';
        break;
      case 404:
        apiError.message = `Resource not found: ${errorMessage}`;
        break;
      case 500:
      case 502:
      case 503:
      case 504:
        apiError.message = `Server error (${response.status}): ${errorMessage}`;
        break;
    }

    const error = new Error(apiError.message) as Error & { apiError: MoltbookApiError };
    error.apiError = apiError;
    throw error;
  }

  /**
   * 投稿を作成
   */
  async createPost(data: CreatePostRequest): Promise<CreatePostResponse> {
    return this.request<CreatePostResponse>('POST', '/api/posts', data);
  }

  /**
   * コメントを投稿
   */
  async createComment(data: CreateCommentRequest): Promise<MoltbookComment> {
    return this.request<MoltbookComment>('POST', '/api/comments', data);
  }

  /**
   * フィードを取得
   */
  async getFeed(cursor?: string): Promise<FeedResponse> {
    const endpoint = cursor ? `/api/feed?cursor=${cursor}` : '/api/feed';
    return this.request<FeedResponse>('GET', endpoint);
  }

  /**
   * Submolt情報を取得
   */
  async getSubmolt(name: string): Promise<Submolt> {
    return this.request<Submolt>('GET', `/api/submolts/${name}`);
  }

  /**
   * 投票を行う
   */
  async vote(data: VoteRequest): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>('POST', '/api/votes', data);
  }
}
