import { useTranslation } from 'react-i18next'

export default function LanguageSwitcher({ onDark = false }: { onDark?: boolean }) {
  const { i18n } = useTranslation()
  const current = i18n.resolvedLanguage?.startsWith('am') ? 'am' : 'en'

  const switchTo = (lng: string) => {
    void i18n.changeLanguage(lng)
  }

  return (
    <div
      className={`language-switcher ${onDark ? 'language-switcher--dark' : ''}`}
      role="group"
      aria-label={i18n.t('common.language')}
    >
      <button
        type="button"
        onClick={() => switchTo('en')}
        aria-pressed={current === 'en'}
        className={current === 'en' ? 'is-current' : ''}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => switchTo('am')}
        aria-pressed={current === 'am'}
        className={current === 'am' ? 'is-current' : ''}
      >
        አማ
      </button>
    </div>
  )
}
