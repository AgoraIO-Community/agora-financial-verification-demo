# Agora 銀行カードサポートアシスタント

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

> **Conversational AI v3：** このブランチは `agora-agents` 3 を通じて Agora Conversational AI v3 API を使用します。以前の v2 Engine 版は [`v2` ブランチ](https://github.com/AgoraIO-Community/agora-financial-verification-demo/tree/v2) に残しています。

Agora、Next.js、サーバー側ツールによる架空の銀行音声デモです。本人確認、取引詳細、操作確認、カード状態やケースの控えへと画面が切り替わります。ツール結果はモデルに返り、サーバーの状態を画面に反映します。

## 機能

- カードサポート：架空プロフィールの確認、取引照会、紛失カードのロック、旅行通知、模擬担当者への引き継ぎ記録。
- 不正利用アラート：ブラウザー内でエージェントが会話を開始し、対象取引を確認します。実際の電話発信は行いません。
- 音声とクリックによる操作、話者別字幕、音声ビジュアライザー、操作確認、失敗時の表示。

すべて架空のデータと操作です。実際のカード変更、異議申立て、担当者への連絡は行いません。公開されたテストプロフィールは本番の本人認証ではありません。

## ローカル実行

Node.js 24 と pnpm 9.15.9 を使用します。

```bash
cp env.local.example .env.local
pnpm install --frozen-lockfile
```

Agora で Conversational AI と RTM を有効にし、cloudflared をインストールします（macOS は `brew install cloudflared`）。設定ファイルをコピーしたら、`.env.local` に `NEXT_PUBLIC_AGORA_APP_ID` とサーバー専用の `NEXT_AGORA_APP_CERTIFICATE` を設定します。

`pnpm dev:voice` は一時的な Cloudflare トンネルを開き、認証ヘッダー付きの `POST /api/bank/tools` だけを転送します。Ctrl+C で終了します。公開 HTTPS オリジンがある場合は `AGENT_TOOL_SERVER_URL` を設定して `pnpm dev` を実行できます。音声ツールの実行後にセッション専用のイベントストリームで通知を受け、最新の状態を取得します。再接続時や発話の切り替わりにも更新します。即時 RTM 配信には `AGORA_CUSTOMER_ID` と `AGORA_CUSTOMER_SECRET` を両方設定します。

```bash
pnpm run doctor
pnpm dev:voice
```

現在のセッションに表示される架空の名前、生年月日、カード末尾だけを使用します。新しいセッションでは別のプロフィールと取引履歴を選び、会話中のデータは一貫して保持します。操作内容を確認してから承認または拒否します。実際の個人情報や銀行パスワードを入力しないでください。

## 状態と検証

ローカルのセッションはメモリに保持し、再起動すると消えます。Vercel や複数インスタンスではサーバー側の `REDIS_URL` で同じ Redis 6.2 以降のプライマリに接続します。セッションの有効期間は 30 分です。Vercel のシステム環境変数を有効にすると、本番では `VERCEL_PROJECT_PRODUCTION_URL` を使用します。プレビューには Agora が到達できる `AGENT_TOOL_SERVER_URL` を指定します。

`pnpm run verify` を実行します。オフライン検証やビルド成功だけでは音声や RTM の動作は証明できません。音声からツール、結果、応答、UI 更新まで別途確認してください。

詳細は [English README](README.md)、[レシピ](RECIPE.md)、[設計](ARCHITECTURE.md)、[開発計画](docs/CARD-SUPPORT-BUILD-PLAN.md)を参照してください。
