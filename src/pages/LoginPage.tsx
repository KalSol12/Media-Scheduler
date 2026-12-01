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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-indigo-500/20 ring-1 ring-indigo-400/40 text-indigo-300 font-bold">
            MS
          </span>
          <div className="text-left">
            <div className="text-white font-semibold tracking-tight text-lg leading-tight">
              {t('common.appName')}
            </div>
            <div className="text-indigo-300/80 text-xs">
              {t('auth.loginTitle')}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white/95 backdrop-blur rounded-2xl shadow-2xl shadow-black/30 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold text-slate-900">
              {mode === 'login' ? t('auth.signIn') : t('auth.register')}
            </h1>
            <LanguageSwitcher />
          </div>
          <p className="text-sm text-slate-500 -mt-2">
            {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
          </p>

          {registered && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg">
              {t('auth.accountCreated')}
            </div>
          )}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg whitespace-pre-line">
              {error}
            </div>
          )}

          {mode === 'register' && (
            <>
              <input
                type="text"
                required
                placeholder={t('auth.fullName')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputCls}
              />
              <input
                type="text"
                placeholder={t('auth.employeeCodeOptional')}
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                className={inputCls}
              />
            </>
          )}

          <input
            type="email"
            required
            placeholder={t('auth.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputCls}
          />
          <input
            type="password"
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
            className="w-full px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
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
            className="w-full text-sm text-indigo-600 hover:text-indigo-500 font-medium"
          >
            {mode === 'login' ? t('auth.noAccountRegister') : t('auth.hasAccountSignIn')}
          </button>
        </form>
      </div>
    </div>
  )
}
