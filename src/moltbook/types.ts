/**
 * MoltBook API Types
 * Based on the API structure described in the MoltBook documentation
 */

/** MoltBook投稿データ */
export interface MoltbookPost {
  id: string;
  title: string;
  content: string;
  submolt: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  upvotes: number;
  downvotes: number;
  commentCount: number;
}

/** 投稿作成リクエスト */
export interface CreatePostRequest {
  title: string;
  content: string;
  submolt: string;
}

/** 投稿作成レスポンス */
export interface CreatePostResponse {
  success: boolean;
  post?: MoltbookPost;
  error?: string;
}

/** コメントデータ */
export interface MoltbookComment {
  id: string;
  postId: string;
  parentId?: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  upvotes: number;
  downvotes: number;
}

/** コメント作成リクエスト */
export interface CreateCommentRequest {
  postId: string;
  content: string;
  parentId?: string;
}

/** フィード取得レスポンス */
export interface FeedResponse {
  posts: MoltbookPost[];
  nextCursor?: string;
  hasMore: boolean;
}

/** Submolt（コミュニティ）情報 */
export interface Submolt {
  name: string;
  description: string;
  memberCount: number;
  postCount: number;
  createdAt: string;
}

/** 投票タイプ */
export type VoteType = 'up' | 'down';

/** 投票リクエスト */
export interface VoteRequest {
  targetType: 'post' | 'comment';
  targetId: string;
  vote: VoteType;
}

/** APIエラー */
export interface MoltbookApiError {
  code: string;
  message: string;
  retryAfter?: number; // レート制限時の待機秒数
}

/** クライアント設定 */
export interface MoltbookClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}
