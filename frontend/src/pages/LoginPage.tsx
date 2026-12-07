import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import LanguageSwitcher from '../components/LanguageSwitcher'

export default function LoginPage() {
  const { user, login } = useAuth()
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (user) return <Navigate to="/" replace />

  const inputCls =
    'w-full border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm bg-white placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-shadow'

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-50 px-4 py-8 sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-indigo-100/70 blur-3xl" />
        <div className="absolute -bottom-48 -right-32 h-[30rem] w-[30rem] rounded-full bg-sky-100/70 blur-3xl" />
      </div>
      <div className="relative grid w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 md:max-w-4xl md:grid-cols-[0.9fr_1.1fr]">
        <section className="relative hidden min-h-[32rem] flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-900 p-10 text-white md:flex lg:p-12">
          <div aria-hidden="true" className="absolute -right-24 top-20 h-72 w-72 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-12 top-32 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <img
              src="/mk-logo.png"
              alt=""
              className="h-11 w-11 rounded-full bg-white object-contain p-0.5 ring-1 ring-white/20"
            />
            <span className="font-semibold tracking-tight">{t('common.appName')}</span>
          </div>
          <div className="relative flex flex-1 items-center justify-center py-6">
            <img
              src="/mk-media-logo.png"
              alt=""
              className="max-h-[12rem] w-auto max-w-full object-contain"
            />
          </div>
          <div className="relative max-w-xs">
            <div className="mb-5 h-1 w-12 rounded-full bg-indigo-400" />
            <h2 className="text-3xl font-semibold leading-tight tracking-tight lg:text-4xl">
              {t('auth.loginTitle')}
            </h2>
          </div>
          <div className="relative flex items-center gap-2 pt-6 text-xs text-indigo-200/80">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {t('common.appName')}
          </div>
        </section>

        <section className="flex items-center px-6 py-8 sm:px-10 sm:py-10 lg:px-12">
          <form onSubmit={handleSubmit} className="w-full space-y-5">
            <div className="flex flex-col items-center gap-2 md:hidden">
              <img
                src="/mk-media-logo.png"
                alt=""
                className="h-28 w-auto max-w-[10rem] object-contain"
              />
              <span className="text-sm font-semibold tracking-tight text-slate-900">
                {t('common.appName')}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                  {t('auth.signIn')}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {t('auth.loginTitle')}
                </p>
              </div>
              <LanguageSwitcher />
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 whitespace-pre-line">
                {error}
              </div>
            )}

            <label className="sr-only" htmlFor="email">{t('auth.email')}</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder={t('auth.email')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
            />
            <label className="sr-only" htmlFor="password">{t('auth.password')}</label>
            <div className="relative">
              <input
                id="password"
                type={passwordVisible ? 'text' : 'password'}
                autoComplete="current-password"
                required
                minLength={6}
                placeholder={t('auth.password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputCls} pr-11`}
              />
              <button
                type="button"
                onClick={() => setPasswordVisible((visible) => !visible)}
                aria-label={passwordVisible ? t('auth.hidePassword') : t('auth.showPassword')}
                aria-pressed={passwordVisible}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-slate-500 transition-colors hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-500"
              >
                {passwordVisible ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A11.7 11.7 0 0112 5c5 0 8.8 4.1 10 7-.4 1-1.2 2.2-2.3 3.3M6.2 6.2C3.9 7.6 2.5 9.6 2 12c1.2 2.9 5 7 10 7 1.4 0 2.7-.3 3.8-.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition duration-200 hover:bg-indigo-500 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? t('common.loading') : t('auth.signIn')}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
