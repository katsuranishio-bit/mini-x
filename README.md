# mini X

X（旧Twitter）風のとてもシンプルな投稿サービス。バックエンドは Supabase。

- メールアドレス + パスワードのログイン / サインアップ（2段階認証なし）
- 280文字までの投稿、タイムライン表示、自分の投稿の削除
- Realtime で他ユーザーの投稿も自動反映

## 技術構成

| | |
|---|---|
| フロント | Vite + Vanilla JS |
| バックエンド | Supabase（Auth + Postgres + Realtime） |
| ホスティング | GitHub Pages（GitHub Actions で自動デプロイ） |

## ローカル開発

```bash
npm install
cp .env.example .env.local   # 値を自分の Supabase プロジェクトのものに書き換える
npm run dev
```

`.env.local` は `.gitignore` 済みで、リポジトリには入りません。

## 環境変数

| 変数名 | 内容 |
|---|---|
| `VITE_SUPABASE_URL` | Supabase プロジェクトの URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase の publishable key（`sb_publishable_...`） |

publishable key はブラウザに露出する前提の公開鍵です。データの保護は Supabase の
RLS（Row Level Security）ポリシーで行っています。`service_role` キーは
このリポジトリのどこにも置かないでください。

## デプロイ

`main` に push すると GitHub Actions が `npm run build` して GitHub Pages に公開します。
ビルド時の環境変数は GitHub リポジトリの **Settings → Secrets and variables → Actions** に
登録した Secrets から注入されます（コードには含まれません）。

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

## データベース

```
profiles  id (= auth.users.id) / username / created_at
posts     id / user_id → profiles.id / content (1〜280文字) / created_at
```

RLS ポリシー:

- `profiles`, `posts` の SELECT は全員に公開
- INSERT は自分の行のみ（`auth.uid()` 一致）
- `posts` の DELETE は投稿者本人のみ
- サインアップ時にトリガーで `profiles` を自動作成（username 重複時は連番を付与）
