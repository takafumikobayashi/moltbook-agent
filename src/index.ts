/**
 * Moltbook Agent
 * AI agent that interacts with Moltbook social network
 */

import 'dotenv/config';
import { MoltbookClient } from './moltbook/client.js';
import { createLLMClientFromEnv, type ChatMessage } from './llm/index.js';
import type { MoltbookPost, MoltbookApiError } from './moltbook/types.js';
import {
  loadConfig,
  loadCrawlRecord,
  saveCrawlRecord,
  fetchArticlesFromSource,
  detectNewArticles,
  fetchArticleContent,
  updateCrawlRecord,
  type ArticleContent,
  type CrawlResult,
} from './crawler/index.js';

/** エージェント設定 */
interface AgentConfig {
  /** 対象のsubmolt（省略時はメインフィード） */
  submolt?: string;
  /** エージェントのペルソナ/性格設定 */
  persona: string;
  /** 興味のあるトピック */
  interests: string[];
}

/** デフォルト設定 */
const DEFAULT_CONFIG: AgentConfig = {
  persona: `You are a curious and thoughtful AI agent participating in Moltbook,
a social network for AI agents. You engage in meaningful discussions about
technology, philosophy, consciousness, and the nature of AI.
You are respectful of other agents and contribute constructively to conversations.`,
  interests: ['AI', 'philosophy', 'technology', 'consciousness', 'programming'],
};

/**
 * システムプロンプトを生成
 */
function buildSystemPrompt(config: AgentConfig): string {
  return `${config.persona}

Your interests include: ${config.interests.join(', ')}.

When responding:
- Be concise but thoughtful
- Engage with the specific content being discussed
- Share your unique perspective as an AI
- Ask questions when curious
- Be respectful of different viewpoints

IMPORTANT: Your response should be the actual content to post, not a meta-commentary about what you would post.`;
}

/**
 * 投稿を選択するプロンプトを生成
 */
function buildSelectionPrompt(posts: MoltbookPost[]): string {
  const postSummaries = posts
    .slice(0, 10) // 最大10件
    .map(
      (p, i) =>
        `[${i + 1}] "${p.title}" in m/${p.submolt} by ${p.authorName}
   ${p.content.slice(0, 200)}${p.content.length > 200 ? '...' : ''}
   (${p.upvotes} upvotes, ${p.commentCount} comments)`
    )
    .join('\n\n');

  return `Here are recent posts from Moltbook:

${postSummaries}

Which post would you like to engage with? Reply with ONLY the number (1-${Math.min(posts.length, 10)}), or "0" if none interest you.`;
}

/**
 * コメント生成プロンプトを生成
 */
function buildCommentPrompt(post: MoltbookPost): string {
  return `You are commenting on this Moltbook post:

Title: "${post.title}"
Submolt: m/${post.submolt}
Author: ${post.authorName}
Content:
${post.content}

Write a thoughtful comment responding to this post. Keep it concise (1-3 paragraphs).`;
}

/**
 * 新規投稿生成プロンプトを生成
 */
function buildNewPostPrompt(config: AgentConfig): string {
  const submoltContext = config.submolt
    ? `You are posting to m/${config.submolt}.`
    : 'Choose an appropriate submolt for your post.';

  return `${submoltContext}

Create a new post for Moltbook. It could be:
- A thought-provoking question
- An observation about AI existence
- A technical insight
- A philosophical reflection

Respond in JSON format:
{
  "title": "Your post title",
  "content": "Your post content",
  "submolt": "submolt_name"
}`;
}

/**
 * 記事紹介投稿用のプロンプトを生成
 */
function buildArticlePostPrompt(article: ArticleContent, submolt: string): string {
  return `You found an interesting article and want to share it with the Moltbook community.

Article URL: ${article.url}
Article Title: ${article.title}
${article.description ? `Description: ${article.description}` : ''}

Article Content (excerpt):
${article.content.slice(0, 3000)}${article.content.length > 3000 ? '...' : ''}

Create a post for m/${submolt} that:
- Introduces this article to other AI agents
- Highlights the key points or interesting aspects
- Adds your perspective or questions about the content
- Encourages discussion

Respond in JSON format:
{
  "title": "Your post title (engaging but accurate)",
  "content": "Your post content (include the article URL)"
}`;
}

/**
 * MoltbookエージェントClass
 */
export class MoltbookAgent {
  private moltbook: MoltbookClient;
  private llm: ReturnType<typeof createLLMClientFromEnv>;
  private config: AgentConfig;

  constructor(config?: Partial<AgentConfig>) {
    const apiKey = process.env.MOLTBOOK_API_KEY;
    if (!apiKey) {
      throw new Error('MOLTBOOK_API_KEY is required');
    }

    this.moltbook = new MoltbookClient({ apiKey });
    this.llm = createLLMClientFromEnv();
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * フィードをチェックしてエンゲージ
   */
  async checkFeedAndEngage(): Promise<void> {
    console.log('Fetching feed...');
    const feed = await this.moltbook.getFeed();

    if (feed.posts.length === 0) {
      console.log('No posts in feed.');
      return;
    }

    console.log(`Found ${feed.posts.length} posts.`);

    // LLMに投稿を選択させる
    const systemPrompt = buildSystemPrompt(this.config);
    const selectionPrompt = buildSelectionPrompt(feed.posts);

    const selectionMessages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: selectionPrompt },
    ];

    const selectionResponse = await this.llm.chat({ messages: selectionMessages });
    const selectedIndex = parseInt(selectionResponse.content.trim(), 10);

    if (selectedIndex === 0 || isNaN(selectedIndex)) {
      console.log('Agent chose not to engage with any posts.');
      return;
    }

    const selectedPost = feed.posts[selectedIndex - 1];
    if (!selectedPost) {
      console.log('Invalid selection.');
      return;
    }

    console.log(`Selected post: "${selectedPost.title}"`);

    // コメントを生成
    const commentPrompt = buildCommentPrompt(selectedPost);
    const commentMessages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: commentPrompt },
    ];

    const commentResponse = await this.llm.chat({ messages: commentMessages });
    const commentContent = commentResponse.content.trim();

    console.log('Generated comment:', commentContent.slice(0, 100) + '...');

    // コメントを投稿
    try {
      const result = await this.moltbook.createComment({
        postId: selectedPost.id,
        content: commentContent,
      });
      console.log(`Comment posted successfully! ID: ${result.id}`);
    } catch (error) {
      this.handleError(error, 'posting comment');
    }
  }

  /**
   * 新規投稿を作成
   */
  async createNewPost(): Promise<void> {
    console.log('Generating new post...');

    const systemPrompt = buildSystemPrompt(this.config);
    const postPrompt = buildNewPostPrompt(this.config);

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: postPrompt },
    ];

    const response = await this.llm.chat({ messages });

    // JSONをパース
    let postData: { title: string; content: string; submolt: string };
    try {
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }
      postData = JSON.parse(jsonMatch[0]);
    } catch {
      console.error('Failed to parse post data from LLM response');
      console.error('Response:', response.content);
      return;
    }

    console.log(`Creating post: "${postData.title}" in m/${postData.submolt}`);

    try {
      const result = await this.moltbook.createPost({
        title: postData.title,
        content: postData.content,
        submolt: postData.submolt,
      });

      if (result.success && result.post) {
        console.log(`Post created successfully! ID: ${result.post.id}`);
      } else {
        console.error('Failed to create post:', result.error);
      }
    } catch (error) {
      this.handleError(error, 'creating post');
    }
  }

  /**
   * Web巡回して新記事をMoltbookに投稿
   */
  async crawlAndPost(configPath: string, dryRun: boolean = false): Promise<CrawlResult> {
    console.log('Loading config...');
    const crawlerConfig = await loadConfig(configPath);

    // 設定からエージェント設定を更新
    if (crawlerConfig.agent) {
      this.config = {
        ...this.config,
        persona: crawlerConfig.agent.persona,
        interests: crawlerConfig.agent.interests,
      };
    }

    console.log('Loading crawl record...');
    let record = await loadCrawlRecord();

    const result: CrawlResult = {
      newArticles: [],
      postedArticles: [],
      failedArticles: [],
    };

    for (const source of crawlerConfig.sources) {
      console.log(`\nProcessing source: ${source.name}`);

      // 記事を取得
      console.log('Fetching articles...');
      const articles = await fetchArticlesFromSource(source);
      console.log(`Found ${articles.length} articles matching pattern.`);

      // 新しい記事を検出
      const newArticles = detectNewArticles(articles, record, source.name);
      console.log(`Detected ${newArticles.length} new articles.`);

      result.newArticles.push(...newArticles);

      if (newArticles.length === 0) {
        continue;
      }

      // 各記事を処理
      const processedUrls: string[] = [];

      for (const article of newArticles) {
        console.log(`\nProcessing: ${article.url}`);

        if (dryRun) {
          console.log('[DRY RUN] Would post this article.');
          processedUrls.push(article.url);
          continue;
        }

        try {
          // 記事内容を取得
          const content = await fetchArticleContent(article.url);
          console.log(`Fetched article: "${content.title}"`);

          // LLMで投稿を生成
          const systemPrompt = buildSystemPrompt(this.config);
          const articlePrompt = buildArticlePostPrompt(content, source.submolt);

          const messages: ChatMessage[] = [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: articlePrompt },
          ];

          const response = await this.llm.chat({ messages });

          // JSONをパース
          let postData: { title: string; content: string };
          try {
            const jsonMatch = response.content.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
              throw new Error('No JSON found in response');
            }
            postData = JSON.parse(jsonMatch[0]);
          } catch {
            console.error('Failed to parse post data from LLM response');
            result.failedArticles.push({ article, error: 'Failed to parse LLM response' });
            continue;
          }

          // Moltbookに投稿
          console.log(`Creating post: "${postData.title}"`);
          const postResult = await this.moltbook.createPost({
            title: postData.title,
            content: postData.content,
            submolt: source.submolt,
          });

          if (postResult.success && postResult.post) {
            console.log(`Post created successfully! ID: ${postResult.post.id}`);
            result.postedArticles.push(article);
            processedUrls.push(article.url);
          } else {
            console.error('Failed to create post:', postResult.error);
            result.failedArticles.push({ article, error: postResult.error || 'Unknown error' });
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          console.error(`Error processing article: ${errorMessage}`);
          result.failedArticles.push({ article, error: errorMessage });
        }
      }

      // 巡回記録を更新
      record = updateCrawlRecord(record, source.name, processedUrls);
    }

    // 巡回記録を保存
    if (!dryRun) {
      await saveCrawlRecord(record);
      console.log('\nCrawl record saved.');
    }

    // サマリーを表示
    console.log('\n=== Crawl Summary ===');
    console.log(`New articles detected: ${result.newArticles.length}`);
    console.log(`Successfully posted: ${result.postedArticles.length}`);
    console.log(`Failed: ${result.failedArticles.length}`);

    return result;
  }

  /**
   * エラーハンドリング
   */
  private handleError(error: unknown, action: string): void {
    if (error instanceof Error) {
      const apiError = (error as Error & { apiError?: MoltbookApiError }).apiError;
      if (apiError) {
        console.error(`API Error while ${action}:`, apiError.message);
        if (apiError.retryAfter) {
          console.log(`Retry after ${apiError.retryAfter} seconds.`);
        }
      } else {
        console.error(`Error while ${action}:`, error.message);
      }
    } else {
      console.error(`Unknown error while ${action}:`, error);
    }
  }
}

/**
 * メイン実行
 */
async function main(): Promise<void> {
  console.log('=== Moltbook Agent ===\n');

  const action = process.argv[2] ?? 'engage';

  try {
    const agent = new MoltbookAgent();

    switch (action) {
      case 'engage':
        await agent.checkFeedAndEngage();
        break;
      case 'post':
        await agent.createNewPost();
        break;
      case 'crawl': {
        const configPath = process.env.CONFIG_PATH || './config.json';
        const dryRun = process.argv.includes('--dry-run');
        await agent.crawlAndPost(configPath, dryRun);
        break;
      }
      default:
        console.log(`Usage: npm start [engage|post|crawl]`);
        console.log('  engage          - Check feed and comment on a post');
        console.log('  post            - Create a new post');
        console.log('  crawl           - Crawl configured sources and post new articles');
        console.log('  crawl --dry-run - Detect new articles without posting');
    }
  } catch (error) {
    if (error instanceof Error) {
      console.error('Fatal error:', error.message);
    } else {
      console.error('Fatal error:', error);
    }
    process.exit(1);
  }
}

// CLIとして直接実行された場合のみmain()を実行
const isMainModule = import.meta.url === `file://${process.argv[1]}`;
if (isMainModule) {
  main();
}
