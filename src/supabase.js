import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error(
    'Supabase の環境変数が未設定です。.env.example をコピーして .env.local を作成してください。'
  )
}

export const supabase = createClient(url, key)
