
import { useState } from 'react'
import { supabase } from '../lib/supabase.js'

export default function Login() {
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const sendOtp = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')

    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
      },
    })

    setBusy(false)

    if (err) {
      setError(err.message)
      return
    }

    setOtpSent(true)
  }

  const verifyOtp = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')

    const { error: err } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otp.trim(),
      type: 'email',
    })

    setBusy(false)

    if (err) {
      setError(err.message)
    }
  }

  return (
    <main className="login">
      <form
        className="panel"
        onSubmit={otpSent ? verifyOtp : sendOtp}
      >
        <h1>{otpSent ? 'Verify OTP' : 'Sign in'}</h1>

        <p className="lead">
          Admin area for your portfolio.
        </p>

        {!otpSent ? (
          <div className="field">
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        ) : (
          <>
            <p className="help">
              Enter the verification code sent to {email}.
            </p>

            <div className="field">
              <label className="label" htmlFor="otp">
                Verification code
              </label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </div>
          </>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button className="btn primary block" disabled={busy}>
          {busy
            ? 'Please wait…'
            : otpSent
              ? 'Verify and sign in'
              : 'Send OTP'}
        </button>

        {otpSent && (
          <button
            type="button"
            className="btn block"
            disabled={busy}
            onClick={() => {
              setOtpSent(false)
              setOtp('')
              setError('')
            }}
          >
            Change email
          </button>
        )}

        <p className="help center">
          <a href="/">← Back to the site</a>
        </p>
      </form>
    </main>
  )
}
