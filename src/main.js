import './style.css'
import { supabase } from './supabase.js'

const app = document.querySelector('#app')

let session = null
let profile = null
let posts = []
let realtimeChannel = null

// ---------- utils ----------

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )

function relativeTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return `${Math.max(0, Math.floor(diff))}秒前`
  if (diff < 3600) return `${Math.floor(diff / 60)}分前`
  if (diff < 86400) return `${Math.floor(diff / 3600)}時間前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}日前`
  return new Date(iso).toLocaleDateString('ja-JP')
}

// ---------- auth view ----------

let authMode = 'login' // 'login' | 'signup'

function renderAuth(message = null) {
  const isSignup = authMode === 'signup'
  app.innerHTML = `
    <div class="header"><h1>mini X</h1></div>
    <form class="auth" id="auth-form">
      <h2>${isSignup ? 'アカウント作成' : 'ログイン'}</h2>
      ${message ? `<div class="msg ${message.type}">${esc(message.text)}</div>` : ''}
      ${
        isSignup
          ? `<input id="username" name="username" placeholder="ユーザー名" autocomplete="username" minlength="2" maxlength="20" required />`
          : ''
      }
      <input id="email" name="email" type="email" placeholder="メールアドレス" autocomplete="email" required />
      <input id="password" name="password" type="password" placeholder="パスワード（6文字以上）" autocomplete="${
        isSignup ? 'new-password' : 'current-password'
      }" minlength="6" required />
      <div class="row">
        <button type="button" class="link" id="toggle-mode">
          ${isSignup ? 'ログインはこちら' : 'アカウントを作る'}
        </button>
        <button type="submit" id="submit">${isSignup ? '登録' : 'ログイン'}</button>
      </div>
    </form>
  `

  document.querySelector('#toggle-mode').onclick = () => {
    authMode = isSignup ? 'login' : 'signup'
    renderAuth()
  }

  document.querySelector('#auth-form').onsubmit = async (e) => {
    e.preventDefault()
    const btn = document.querySelector('#submit')
    btn.disabled = true

    const email = document.querySelector('#email').value.trim()
    const password = document.querySelector('#password').value

    try {
      if (isSignup) {
        const username = document.querySelector('#username').value.trim()
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username } },
        })
        if (error) throw error
        if (!data.session) {
          authMode = 'login'
          renderAuth({
            type: 'info',
            text: '確認メールを送りました。メール内のリンクを開いてからログインしてください。',
          })
          return
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (err) {
      btn.disabled = false
      renderAuth({ type: 'error', text: translateError(err.message) })
    }
  }
}

function translateError(msg) {
  if (/Invalid login credentials/i.test(msg))
    return 'メールアドレスかパスワードが違います。'
  if (/User already registered/i.test(msg))
    return 'このメールアドレスは登録済みです。ログインしてください。'
  if (/Email not confirmed/i.test(msg))
    return 'メールアドレスが未確認です。確認メールのリンクを開いてください。'
  if (/Password should be/i.test(msg)) return 'パスワードは6文字以上にしてください。'
  return msg
}

// ---------- timeline view ----------

function renderTimeline() {
  app.innerHTML = `
    <div class="header">
      <h1>mini X</h1>
      <div class="me">
        <span>@${esc(profile?.username ?? '...')}</span>
        <button class="ghost" id="logout">ログアウト</button>
      </div>
    </div>
    <form class="composer" id="composer">
      <textarea id="content" placeholder="いまどうしてる？" maxlength="280"></textarea>
      <div class="row">
        <span class="counter" id="counter">0 / 280</span>
        <button type="submit" id="post-btn" disabled>ポストする</button>
      </div>
    </form>
    <div id="feed"><div class="loading">読み込み中…</div></div>
  `

  const textarea = document.querySelector('#content')
  const counter = document.querySelector('#counter')
  const postBtn = document.querySelector('#post-btn')

  textarea.oninput = () => {
    const len = [...textarea.value].length
    counter.textContent = `${len} / 280`
    counter.classList.toggle('over', len > 280)
    postBtn.disabled = len === 0 || len > 280
  }

  document.querySelector('#logout').onclick = () => supabase.auth.signOut()

  document.querySelector('#composer').onsubmit = async (e) => {
    e.preventDefault()
    const content = textarea.value.trim()
    if (!content) return
    postBtn.disabled = true

    const { error } = await supabase
      .from('posts')
      .insert({ content, user_id: session.user.id })

    if (error) {
      alert('投稿に失敗しました: ' + error.message)
      postBtn.disabled = false
      return
    }
    textarea.value = ''
    textarea.dispatchEvent(new Event('input'))
    await loadPosts()
  }

  renderFeed()
}

function renderFeed() {
  const feed = document.querySelector('#feed')
  if (!feed) return

  if (posts.length === 0) {
    feed.innerHTML = '<div class="empty">まだ投稿がありません。最初の一言をどうぞ。</div>'
    return
  }

  feed.innerHTML = posts
    .map(
      (p) => `
      <article class="post">
        <div class="meta">
          <span class="name">@${esc(p.profiles?.username ?? 'unknown')}</span>
          <span class="time">${esc(relativeTime(p.created_at))}</span>
        </div>
        <div class="body">${esc(p.content)}</div>
        ${
          p.user_id === session?.user?.id
            ? `<button class="delete" data-id="${esc(p.id)}">削除</button>`
            : ''
        }
      </article>`
    )
    .join('')

  feed.querySelectorAll('.delete').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true
      const { error } = await supabase.from('posts').delete().eq('id', btn.dataset.id)
      if (error) {
        alert('削除に失敗しました: ' + error.message)
        btn.disabled = false
        return
      }
      await loadPosts()
    }
  })
}

async function loadPosts() {
  const { data, error } = await supabase
    .from('posts')
    .select('id, content, created_at, user_id, profiles(username)')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error(error)
    return
  }
  posts = data ?? []
  renderFeed()
}

function subscribeRealtime() {
  if (realtimeChannel) return
  realtimeChannel = supabase
    .channel('public:posts')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => {
      loadPosts()
    })
    .subscribe()
}

function unsubscribeRealtime() {
  if (!realtimeChannel) return
  supabase.removeChannel(realtimeChannel)
  realtimeChannel = null
}

// ---------- boot ----------

async function loadProfile() {
  const { data } = await supabase
    .from('profiles')
    .select('id, username')
    .eq('id', session.user.id)
    .maybeSingle()
  profile = data
  return profile
}

async function render() {
  if (!session) {
    unsubscribeRealtime()
    profile = null
    posts = []
    renderAuth()
    return
  }
  // セッションは残っているがユーザーが消えている等の壊れた状態ならログイン画面に戻す
  if (!(await loadProfile())) {
    await supabase.auth.signOut()
    session = null
    renderAuth()
    return
  }
  renderTimeline()
  subscribeRealtime()
  await loadPosts()
}

supabase.auth.getSession().then(({ data }) => {
  session = data.session
  render()
})

supabase.auth.onAuthStateChange((_event, newSession) => {
  const changed = newSession?.user?.id !== session?.user?.id
  session = newSession
  if (changed) render()
})
