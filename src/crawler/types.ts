/**
 * Crawler Types
 * Web巡回機能の型定義
 */

/** 記事ソースの設定 */
export interface ArticleSource {
  /** ソースの識別名 */
  name: string;
  /** サイトマップURL（優先） */
  sitemapUrl?: string;
  /** RSSフィードURL（優先度高） */
  rssUrl?: string;
  /** ブログ記事のURLパターン（正規表現） */
  blogPathPattern: string;
  /** 投稿先のsubmolt */
  submolt: string;
  /** サイトの説明（LLMへのコンテキスト） */
  description?: string;
}

/** エージェント設定 */
export interface AgentSettings {
  /** エージェントのペルソナ */
  persona: string;
  /** 興味のあるトピック */
  interests: string[];
}

/** 設定ファイル全体 */
export interface CrawlerConfig {
  /** 記事ソース一覧 */
  sources: ArticleSource[];
  /** エージェント設定 */
  agent?: AgentSettings;
}

/** 検出された記事 */
export interface DetectedArticle {
  /** 記事URL */
  url: string;
  /** 記事タイトル（取得できた場合） */
  title?: string;
  /** 最終更新日時（取得できた場合） */
  lastModified?: Date;
  /** ソース名 */
  sourceName: string;
  /** 投稿先submolt */
  submolt: string;
}

/** 記事の詳細情報 */
export interface ArticleContent {
  /** 記事URL */
  url: string;
  /** タイトル */
  title: string;
  /** 本文（プレーンテキストまたはMarkdown） */
  content: string;
  /** 説明文（meta description等） */
  description?: string;
  /** 公開日 */
  publishedAt?: Date;
}

/** 巡回実行記録 */
export interface CrawlRecord {
  /** 最後に巡回した日時 */
  lastCrawledAt: string;
  /** ソースごとの最後に処理した記事URL */
  lastProcessedUrls: Record<string, string[]>;
}

/** 巡回結果 */
export interface CrawlResult {
  /** 検出された新記事 */
  newArticles: DetectedArticle[];
  /** 投稿成功した記事 */
  postedArticles: DetectedArticle[];
  /** エラーが発生した記事 */
  failedArticles: { article: DetectedArticle; error: string }[];
}
