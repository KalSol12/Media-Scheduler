import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { register } from '../api/client'
import LanguageSwitcher from '../components/LanguageSwitcher'

export default function LoginPage() {
  const { user, login } = useAuth()
  const { t } = useTranslation()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [employeeCode, setEmployeeCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [registered, setRegistered] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'register') {
        await register({
          email,
          password,
          fullName,
          employeeCode: employeeCode || undefined,
        })
        setRegistered(true)
        setMode('login')
        return
      }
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
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sm font-bold ring-1 ring-white/20">
              MS
            </span>
            <span className="font-semibold tracking-tight">{t('common.appName')}</span>
          </div>
          <div className="relative max-w-xs">
            <div className="mb-5 h-1 w-12 rounded-full bg-indigo-400" />
            <h2 className="text-3xl font-semibold leading-tight tracking-tight lg:text-4xl">
              {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
            </h2>
          </div>
          <div className="relative flex items-center gap-2 text-xs text-indigo-200/80">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {t('common.appName')}
          </div>
        </section>

        <section className="flex items-center px-6 py-8 sm:px-10 sm:py-10 lg:px-12">
          <form onSubmit={handleSubmit} className="w-full space-y-5">
            <div className="mb-6 flex items-center gap-3 md:hidden">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
                MS
              </span>
              <span className="font-semibold tracking-tight text-slate-900">
                {t('common.appName')}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                  {mode === 'login' ? t('auth.signIn') : t('auth.register')}
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
                </p>
              </div>
              <LanguageSwitcher />
            </div>

            {registered && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {t('auth.accountCreated')}
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 whitespace-pre-line">
                {error}
              </div>
            )}

            {mode === 'register' && (
              <>
                <label className="sr-only" htmlFor="full-name">{t('auth.fullName')}</label>
                <input
                  id="full-name"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder={t('auth.fullName')}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputCls}
                />
                <label className="sr-only" htmlFor="employee-code">{t('auth.employeeCodeOptional')}</label>
                <input
                  id="employee-code"
                  type="text"
                  autoComplete="off"
                  placeholder={t('auth.employeeCodeOptional')}
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  className={inputCls}
                />
              </>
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
            <input
              id="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              placeholder={t('auth.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition duration-200 hover:bg-indigo-500 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? t('common.loading') : mode === 'login' ? t('auth.signIn') : t('auth.register')}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setError(null)
                setRegistered(false)
              }}
              className="w-full rounded-lg py-2 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-50 hover:text-indigo-800"
            >
              {mode === 'login' ? t('auth.noAccountRegister') : t('auth.hasAccountSignIn')}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
