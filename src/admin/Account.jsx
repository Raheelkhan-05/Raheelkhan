import { useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useUI } from './ui-context.js'

export default function Account({ email }) {
  const { toast } = useUI()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (pw.length < 10) return setError('Use at least 10 characters.')
    if (pw !== pw2) return setError('The two passwords don’t match.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (err) return setError(err.message)
    setPw('')
    setPw2('')
    toast('Password changed.')
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Account</h1>
        <p className="lead">Signed in as <strong>{email}</strong>.</p>
      </div>
      <form className="panel narrow" onSubmit={submit}>
        <h2>Change password</h2>
        <div className="field">
          <label className="label" htmlFor="pw">New password</label>
          <input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="pw2">Repeat new password</label>
          <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? 'Saving…' : 'Update password'}</button>
      </form>
    </div>
  )
}
