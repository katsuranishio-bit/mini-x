import { defineConfig } from 'vite'

// GitHub Pages のプロジェクトページ（https://<user>.github.io/mini-x/）で動くように
// 本番ビルドのみ base を付ける。ローカル開発は '/' のまま。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/mini-x/' : '/',
}))
