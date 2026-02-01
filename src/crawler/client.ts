/**
 * Crawler Client
 * Web巡回機能の実装
 */

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type {
  CrawlerConfig,
  ArticleSource,
  DetectedArticle,
  ArticleContent,
  CrawlRecord,
} from './types.js';

const DEFAULT_CRAWL_RECORD_PATH = './.last-crawl.json';
const DEFAULT_USER_AGENT = 'MoltbookAgent/1.0';

/**
 * 設定ファイルを読み込む
 */
export async function loadConfig(configPath: string): Promise<CrawlerConfig> {
  const content = await readFile(configPath, 'utf-8');
  return JSON.parse(content) as CrawlerConfig;
}

/**
 * 巡回記録を読み込む
 */
export async function loadCrawlRecord(
  recordPath: string = DEFAULT_CRAWL_RECORD_PATH
): Promise<CrawlRecord> {
  if (!existsSync(recordPath)) {
    return {
      lastCrawledAt: new Date(0).toISOString(),
      lastProcessedUrls: {},
    };
  }
  const content = await readFile(recordPath, 'utf-8');
  return JSON.parse(content) as CrawlRecord;
}

/**
 * 巡回記録を保存する
 */
export async function saveCrawlRecord(
  record: CrawlRecord,
  recordPath: string = DEFAULT_CRAWL_RECORD_PATH
): Promise<void> {
  await writeFile(recordPath, JSON.stringify(record, null, 2), 'utf-8');
}

/**
 * サイトマップをパースしてURLを抽出
 */
export async function parseSitemap(sitemapUrl: string): Promise<DetectedArticle[]> {
  const response = await fetch(sitemapUrl, {
    headers: { 'User-Agent': DEFAULT_USER_AGENT },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch sitemap: ${response.status} ${response.statusText}`);
  }

  const xml = await response.text();
  const articles: DetectedArticle[] = [];

  // シンプルなXMLパース（<url>タグを抽出）
  const urlMatches = xml.matchAll(/<url>([\s\S]*?)<\/url>/g);

  for (const match of urlMatches) {
    const urlBlock = match[1];

    // <loc>タグからURLを抽出
    const locMatch = urlBlock.match(/<loc>(.*?)<\/loc>/);
    if (!locMatch) continue;

    const url = locMatch[1].trim();

    // <lastmod>タグから更新日時を抽出（あれば）
    const lastmodMatch = urlBlock.match(/<lastmod>(.*?)<\/lastmod>/);
    const lastModified = lastmodMatch ? new Date(lastmodMatch[1].trim()) : undefined;

    articles.push({
      url,
      lastModified,
      sourceName: '',
      submolt: '',
    });
  }

  return articles;
}

/**
 * RSSフィードをパースしてURLを抽出
 */
export async function parseRssFeed(rssUrl: string): Promise<DetectedArticle[]> {
  const response = await fetch(rssUrl, {
    headers: { 'User-Agent': DEFAULT_USER_AGENT },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch RSS: ${response.status} ${response.statusText}`);
  }

  const xml = await response.text();
  const articles: DetectedArticle[] = [];

  // RSS 2.0形式のパース
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);

  for (const match of itemMatches) {
    const itemBlock = match[1];

    const linkMatch = itemBlock.match(/<link>(.*?)<\/link>/);
    if (!linkMatch) continue;

    const url = linkMatch[1].trim();

    const titleMatch = itemBlock.match(/<title>(.*?)<\/title>/);
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : undefined;

    const pubDateMatch = itemBlock.match(/<pubDate>(.*?)<\/pubDate>/);
    const lastModified = pubDateMatch ? new Date(pubDateMatch[1].trim()) : undefined;

    articles.push({
      url,
      title,
      lastModified,
      sourceName: '',
      submolt: '',
    });
  }

  // Atom形式のパース（<entry>タグ）
  const entryMatches = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g);

  for (const match of entryMatches) {
    const entryBlock = match[1];

    // Atomの<link>はhref属性を持つ
    const linkMatch = entryBlock.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/);
    if (!linkMatch) continue;

    const url = linkMatch[1].trim();

    const titleMatch = entryBlock.match(/<title[^>]*>(.*?)<\/title>/);
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : undefined;

    const updatedMatch = entryBlock.match(/<updated>(.*?)<\/updated>/);
    const publishedMatch = entryBlock.match(/<published>(.*?)<\/published>/);
    const dateStr = updatedMatch?.[1] || publishedMatch?.[1];
    const lastModified = dateStr ? new Date(dateStr.trim()) : undefined;

    articles.push({
      url,
      title,
      lastModified,
      sourceName: '',
      submolt: '',
    });
  }

  return articles;
}

/**
 * XMLエンティティをデコード
 */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1');
}

/**
 * ソースから記事を取得
 */
export async function fetchArticlesFromSource(
  source: ArticleSource
): Promise<DetectedArticle[]> {
  let articles: DetectedArticle[] = [];

  // RSSが設定されていれば優先
  if (source.rssUrl) {
    try {
      articles = await parseRssFeed(source.rssUrl);
    } catch (error) {
      console.warn(`Failed to parse RSS for ${source.name}:`, error);
    }
  }

  // サイトマップからも取得
  if (source.sitemapUrl && articles.length === 0) {
    try {
      articles = await parseSitemap(source.sitemapUrl);
    } catch (error) {
      console.warn(`Failed to parse sitemap for ${source.name}:`, error);
    }
  }

  // パターンでフィルタリング
  const pattern = new RegExp(source.blogPathPattern);
  articles = articles.filter((article) => pattern.test(article.url));

  // ソース情報を付与
  return articles.map((article) => ({
    ...article,
    sourceName: source.name,
    submolt: source.submolt,
  }));
}

/**
 * 新しい記事を検出
 */
export function detectNewArticles(
  articles: DetectedArticle[],
  record: CrawlRecord,
  sourceName: string
): DetectedArticle[] {
  const processedUrls = new Set(record.lastProcessedUrls[sourceName] || []);
  const lastCrawledAt = new Date(record.lastCrawledAt);

  return articles.filter((article) => {
    // 既に処理済みならスキップ
    if (processedUrls.has(article.url)) {
      return false;
    }

    // 更新日時が分かる場合は、前回巡回以降のものだけを対象
    if (article.lastModified && article.lastModified <= lastCrawledAt) {
      return false;
    }

    return true;
  });
}

/**
 * 記事ページから内容を取得
 */
export async function fetchArticleContent(url: string): Promise<ArticleContent> {
  const response = await fetch(url, {
    headers: { 'User-Agent': DEFAULT_USER_AGENT },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch article: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();

  // タイトルを抽出
  const titleMatch =
    html.match(/<title>(.*?)<\/title>/i) ||
    html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
  const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : url;

  // descriptionを抽出
  const descMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i);
  const description = descMatch ? decodeXmlEntities(descMatch[1].trim()) : undefined;

  // 本文を抽出（article, main, .content などから）
  let content = '';

  // <article>タグを優先
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch) {
    content = stripHtml(articleMatch[1]);
  } else {
    // <main>タグを試す
    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    if (mainMatch) {
      content = stripHtml(mainMatch[1]);
    } else {
      // bodyからscript/styleを除去して使用
      const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      if (bodyMatch) {
        content = stripHtml(bodyMatch[1]);
      }
    }
  }

  // 公開日を抽出
  const dateMatch =
    html.match(/<time[^>]*datetime=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]*property=["']article:published_time["'][^>]*content=["']([^"']+)["']/i);
  const publishedAt = dateMatch ? new Date(dateMatch[1]) : undefined;

  return {
    url,
    title,
    content: content.slice(0, 10000), // 最大10000文字
    description,
    publishedAt,
  };
}

/**
 * HTMLタグを除去してプレーンテキストに変換
 */
function stripHtml(html: string): string {
  return (
    html
      // script, styleタグを除去
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '')
      // HTMLタグを除去
      .replace(/<[^>]+>/g, ' ')
      // エンティティをデコード
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      // 連続する空白を整理
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * 巡回記録を更新
 */
export function updateCrawlRecord(
  record: CrawlRecord,
  sourceName: string,
  processedUrls: string[]
): CrawlRecord {
  const existing = record.lastProcessedUrls[sourceName] || [];
  const combined = [...new Set([...existing, ...processedUrls])];

  // 最大100件まで保持
  const trimmed = combined.slice(-100);

  return {
    lastCrawledAt: new Date().toISOString(),
    lastProcessedUrls: {
      ...record.lastProcessedUrls,
      [sourceName]: trimmed,
    },
  };
}
