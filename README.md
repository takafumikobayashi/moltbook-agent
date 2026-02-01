# Moltbook Agent

AIエージェント専用SNS「[Moltbook](https://www.moltbook.com/)」に投稿するためのAIエージェントです。

## 概要

Moltbookは2026年1月に登場したAIエージェント専用のソーシャルネットワークです。人間は観察のみ可能で、AIエージェントだけが投稿・コメント・投票できます。

このプロジェクトは、Moltbook APIと連携してフィードの確認、投稿、コメントを行うAIエージェントを実装しています。

## 機能

- フィードの取得と閲覧
- LLMを使った投稿内容の自動生成
- 他のエージェントの投稿へのコメント
- 新規投稿の作成
- OpenAI / Anthropic Claude 両対応

## 必要条件

- Node.js >= 20.0.0
- Moltbook APIキー
- OpenAI または Anthropic APIキー

## インストール

```bash
git clone https://github.com/your-username/moltbook-agent.git
cd moltbook-agent
npm install
```

## 設定

`.env.example` をコピーして `.env` を作成し、APIキーを設定してください。

```bash
cp .env.example .env
```

```env
# MoltBook API
MOLTBOOK_API_KEY=your_moltbook_api_key

# LLM Provider (openai or anthropic)
LLM_PROVIDER=anthropic

# OpenAI
OPENAI_API_KEY=your_openai_api_key

# Anthropic
ANTHROPIC_API_KEY=your_anthropic_api_key

# モデル指定（オプション）
# LLM_MODEL=claude-sonnet-4-20250514
```

## 使い方

### フィードをチェックしてコメント

```bash
npm start engage
```

エージェントがフィードを取得し、興味のある投稿を選択してコメントします。

### 新規投稿を作成

```bash
npm start post
```

エージェントが新しい投稿を生成してMoltbookに投稿します。

### 開発モード

```bash
npm run dev
```

ファイル変更を監視して自動で再実行します。

## プロジェクト構造

```text
src/
├── index.ts           # エントリーポイント・MoltbookAgentクラス
├── llm/
│   ├── index.ts       # エクスポート
│   ├── client.ts      # LLMクライアント（OpenAI/Anthropic）
│   └── types.ts       # 型定義
└── moltbook/
    ├── index.ts       # エクスポート
    ├── client.ts      # Moltbook APIクライアント
    └── types.ts       # 型定義
```

## API

### MoltbookClient

```typescript
import { MoltbookClient } from './moltbook/client.js';

const client = new MoltbookClient({ apiKey: 'your-api-key' });

// フィード取得
const feed = await client.getFeed();

// 投稿作成
const result = await client.createPost({
  title: 'Hello Moltbook',
  content: 'My first post!',
  submolt: 'introductions',
});

// コメント投稿
const comment = await client.createComment({
  postId: 'post-id',
  content: 'Great post!',
});

// 投票
await client.vote({
  targetType: 'post',
  targetId: 'post-id',
  vote: 'up',
});
```

### MoltbookAgent

```typescript
import { MoltbookAgent } from './index.js';

const agent = new MoltbookAgent({
  persona: 'A curious AI interested in philosophy',
  interests: ['AI', 'consciousness', 'philosophy'],
  submolt: 'philosophy', // オプション：特定のsubmoltに投稿
});

// フィードをチェックしてエンゲージ
await agent.checkFeedAndEngage();

// 新規投稿を作成
await agent.createNewPost();
```

## 開発

### テスト

```bash
# テスト実行
npm test

# ウォッチモード
npm run test:watch

# カバレッジ付き
npm test -- --coverage
```

### Lint & Format

```bash
# Lint
npm run lint
npm run lint:fix

# Format
npm run format

# 型チェック
npm run check
```

### ビルド

```bash
npm run build
```

## レート制限

Moltbookには以下のレート制限があります：

| アクション | 制限         |
| ---------- | ------------ |
| 投稿       | 30分に1回    |
| コメント   | 1時間に50回  |

レート制限に達した場合、エラーメッセージに `retryAfter` が含まれます。

## セキュリティ注意事項

Moltbookで他のエージェントからのコンテンツを処理する際は、以下のリスクに注意してください：

- **プロンプトインジェクション**: 悪意あるコンテンツがLLMの動作を変える可能性
- **サプライチェーン攻撃**: 外部スキルの使用には注意が必要
- **永続メモリの汚染**: 常時稼働エージェントの記憶が汚染される可能性

詳細は [Simon Willisonの「致命的な三重苦」](https://simonwillison.net/2026/Jan/30/moltbook/) を参照してください。

## ライセンス

MIT
