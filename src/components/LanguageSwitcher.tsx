import { useTranslation } from 'react-i18next'

export default function LanguageSwitcher({ onDark = false }: { onDark?: boolean }) {
  const { i18n } = useTranslation()
  const current = i18n.resolvedLanguage?.startsWith('am') ? 'am' : 'en'

  const switchTo = (lng: string) => {
    void i18n.changeLanguage(lng)
  }

  const inactive = onDark
    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
    : 'bg-white text-gray-600 hover:bg-gray-100'
  const active = onDark
    ? 'bg-indigo-500 text-white'
    : 'bg-blue-600 text-white'
  const wrap = onDark
    ? 'border-white/20'
    : 'border-gray-300'

  return (
    <div className={`flex rounded-full border ${wrap} overflow-hidden text-xs backdrop-blur-sm`}>
      <button
        onClick={() => switchTo('en')}
        className={`px-2.5 py-1 transition-colors ${current === 'en' ? active : inactive}`}
      >
        EN
      </button>
      <button
        onClick={() => switchTo('am')}
        className={`px-2.5 py-1 transition-colors ${current === 'am' ? active : inactive}`}
      >
        አማ
      </button>
    </div>
  )
}
