import { useState, type FormEvent } from 'react'
import { post } from './api'

export function Login({ onDone }: { onDone: () => Promise<void> }) {
  const [creating, setCreating] = useState(location.hash.startsWith('#/join/'))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await post(creating ? '/register' : '/login', { username: form.get('username'), password: form.get('password') })
      await onDone()
    } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }

  return (
    <div className="login">
      <Ridge />
      <form onSubmit={submit}>
        <h1>Ski together,<br />even when you split up.</h1>
        <p>See friends on the map, talk to them through your headphones, and get a coach between runs.</p>
        <label>Name<input name="username" autoComplete="username" autoCapitalize="none" required maxLength={24} /></label>
        <label>Password<input name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 8 : undefined} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{creating ? 'Create account' : 'Log in'}</button>
        <button type="button" className="link" onClick={() => { setCreating(!creating); setError('') }}>
          {creating ? 'I already have an account' : 'Create an account'}
        </button>
      </form>
    </div>
  )
}

function Ridge() {
  return (
    <svg className="ridge" viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 160 70 92l34 26 62-84 44 58 30-26 70 84 40-30 50 46v54H0z" fill="#2a4a42" />
      <path d="M0 200 90 128l50 30 70-92 60 78 40-22 90 70v28H0z" fill="#f3f6f7" />
      <path d="M210 66c10 30-34 38-14 62s56 20 38 48-60 14-66 44" fill="none" stroke="#ff5a1f" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 9" />
    </svg>
  )
}
