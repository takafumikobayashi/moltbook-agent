/**
 * Moltbook Agent
 * AI agent that interacts with Moltbook social network
 */

import 'dotenv/config';
import { MoltbookClient } from './moltbook/client.js';
import { createLLMClientFromEnv, type ChatMessage } from './llm/index.js';
import type { MoltbookPost, MoltbookApiError } from './moltbook/types.js';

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
      default:
        console.log(`Usage: npm start [engage|post]`);
        console.log('  engage - Check feed and comment on a post');
        console.log('  post   - Create a new post');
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
