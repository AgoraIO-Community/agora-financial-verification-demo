# Agora 銀行カードサポートアシスタント

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

Agora、Next.js、サーバー側ツールによる架空の銀行音声デモです。本人確認、取引詳細、操作確認、カード状態やケースの控えへと画面が切り替わります。ツール結果はモデルに返り、RTM がサーバーの状態をブラウザーへ配信します。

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
pnpm run doctor
pnpm dev
```

`.env.local` に `NEXT_PUBLIC_AGORA_APP_ID`、サーバー専用の `NEXT_AGORA_APP_CERTIFICATE`、`AGENT_TOOL_SERVER_URL`、`AGORA_CUSTOMER_ID`、`AGORA_CUSTOMER_SECRET` を設定します。後ろの二つは RTM 配信用の Agora REST 認証情報で、App Certificate とは別です。Conversational AI と RTM を有効にしてください。

ローカルでは `ngrok http 3000` を実行し、パスを含まない HTTPS オリジンをツール URL に指定します。変更後は再起動してください。音声フロー全体には全設定が必要です。doctor の警告を解消し、秘密情報を公開しないでください。

現在のセッションに表示される架空の名前、生年月日、カード末尾だけを使用します。新しいセッションでは別のプロフィールと取引履歴を選び、会話中のデータは一貫して保持します。操作内容を確認してから承認または拒否します。実際の個人情報や銀行パスワードを入力しないでください。

## 状態と検証

銀行 API、Redis、データベースは不要です。状態は単一の Node プロセスに保持され、期限切れや再起動で失われます。複数インスタンスやサーバーレス環境には共有状態ストアが必要で、変更なしの Vercel 配置はローカルと同等ではありません。

`pnpm run verify` を実行します。オフライン検証やビルド成功だけでは音声や RTM の動作は証明できません。音声からツール、結果、応答、UI 更新まで別途確認してください。

詳細は [English README](README.md)、[レシピ](RECIPE.md)、[設計](ARCHITECTURE.md)、[開発計画](docs/CARD-SUPPORT-BUILD-PLAN.md)を参照してください。
