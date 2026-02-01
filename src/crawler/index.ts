/**
 * Crawler Module
 */

export {
  loadConfig,
  loadCrawlRecord,
  saveCrawlRecord,
  parseSitemap,
  parseRssFeed,
  fetchArticlesFromSource,
  detectNewArticles,
  fetchArticleContent,
  updateCrawlRecord,
} from './client.js';

export type {
  CrawlerConfig,
  ArticleSource,
  DetectedArticle,
  ArticleContent,
  CrawlRecord,
  CrawlResult,
  AgentSettings,
} from './types.js';
