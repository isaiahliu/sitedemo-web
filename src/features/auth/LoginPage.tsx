import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { describeError } from '../../lib/errors'
import { useAuth } from './auth-context'
import { Alert, Button, TextField } from '../../components/ui'

type Mode = 'signin' | 'signup'

export function LoginPage() {
  const { session, loading } = useAuth()
  const location = useLocation()

  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)

  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? '/orders'

  if (!loading && session) {
    return <Navigate to={redirectTo} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setSubmitting(true)

    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName.trim() || email.split('@')[0] },
            emailRedirectTo: `${window.location.origin}/orders`,
          },
        })
        if (signUpError) throw signUpError

        // 开启邮箱确认时 signUp 不会直接返回 session
        if (!data.session) {
          setNotice('Account created. Check your inbox to confirm the email, then sign in.')
          setMode('signin')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
        if (signInError) throw signInError
      }
    } catch (err) {
      setError(describeError(err))
    } finally {
      setSubmitting(false)
    }
  }

  // 重置 Site URL / 白名单后，老邮件里的链接不会变，需要重新发一封
  async function handleResend() {
    const target = email.trim()
    if (target.length === 0) {
      setError('Enter your email address first, then resend the confirmation link.')
      return
    }

    setResending(true)
    setError(null)
    setNotice(null)

    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: target,
        options: { emailRedirectTo: `${window.location.origin}/orders` },
      })
      if (resendError) throw resendError
      setNotice('Confirmation email sent again. Check your inbox (and spam folder).')
    } catch (err) {
      setError(describeError(err))
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__brand">
          <span className="brand__mark">SD</span>
          <div>
            <strong>Sitedemo</strong>
            <span>Procurement</span>
          </div>
        </div>

        <h1 className="auth__title">
          {mode === 'signin' ? 'Sign in' : 'Create an account'}
        </h1>
        <p className="auth__subtitle">
          Purchase order management demo — Cloudflare Workers frontend, Supabase backend.
        </p>

        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={mode === 'signin' ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => {
              setMode('signin')
              setError(null)
              setNotice(null)
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={mode === 'signup' ? 'tabs__item tabs__item--active' : 'tabs__item'}
            onClick={() => {
              setMode('signup')
              setError(null)
              setNotice(null)
            }}
          >
            Sign up
          </button>
        </div>

        <form className="form" onSubmit={handleSubmit} noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {notice ? <Alert tone="info">{notice}</Alert> : null}

          {mode === 'signup' ? (
            <TextField
              label="Full name"
              autoComplete="name"
              value={fullName}
              onChange={(value) => setFullName(value)}
              placeholder="Ada Lovelace"
            />
          ) : null}

          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(value) => setEmail(value)}
            placeholder="you@company.com"
          />

          <TextField
            label="Password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(value) => setPassword(value)}
            placeholder="At least 6 characters"
            hint={mode === 'signup' ? 'At least 6 characters.' : undefined}
          />

          <Button type="submit" block disabled={submitting}>
            {submitting ? 'Working…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>

          {mode === 'signin' ? (
            <p className="auth__resend">
              Didn&apos;t get the confirmation email?{' '}
              <button
                type="button"
                className="link"
                onClick={() => void handleResend()}
                disabled={resending}
              >
                {resending ? 'Sending…' : 'Resend it'}
              </button>
            </p>
          ) : null}
        </form>

        <div className="auth__demo">
          <span>Local demo account:</span>
          <code>demo@sitedemo.dev / demo1234!</code>
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode('signin')
              setEmail('demo@sitedemo.dev')
              setPassword('demo1234!')
            }}
          >
            Fill it in
          </button>
        </div>

        <p className="auth__footnote">
          Needs a Supabase project: copy <code>sitedemo-web/.env.example</code> to
          <code>.env.local</code> and set <code>VITE_SUPABASE_URL</code> + key.
        </p>
      </div>
    </div>
  )
}
