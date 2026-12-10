import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

type ScheduleAction = () => void | Promise<void>

interface ScheduleActionsSelectProps {
  onView: ScheduleAction
  onEdit?: ScheduleAction
  onSubmit?: ScheduleAction
  onWithdraw?: ScheduleAction
  onDelete?: ScheduleAction
}

export default function ScheduleActionsSelect({
  onView,
  onEdit,
  onSubmit,
  onWithdraw,
  onDelete,
}: ScheduleActionsSelectProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number; width: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const actions: { value: string; label: string; run: ScheduleAction }[] = [
    { value: 'view', label: t('schedules.viewDetails'), run: onView },
    ...(onEdit ? [{ value: 'edit', label: t('common.edit'), run: onEdit }] : []),
    ...(onSubmit ? [{ value: 'submit', label: t('schedules.submit'), run: onSubmit }] : []),
    ...(onWithdraw ? [{ value: 'withdraw', label: t('schedules.withdraw'), run: onWithdraw }] : []),
    ...(onDelete ? [{ value: 'delete', label: t('common.delete'), run: onDelete }] : []),
  ]

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    const closeOnScroll = () => setOpen(false)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('resize', closeOnScroll)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('resize', closeOnScroll)
    }
  }, [open])

  return (
    <div className="row-actions-menu-wrap" ref={containerRef}>
      <button
        type="button"
        className={`row-actions-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        ref={triggerRef}
        onClick={() => {
          if (!open) {
            const rect = triggerRef.current?.getBoundingClientRect()
            if (rect) {
              const width = Math.max(160, rect.width)
              setMenuPosition({
                top: Math.min(rect.bottom + 5, window.innerHeight - 220),
                left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
                width,
              })
            }
          }
          setOpen((current) => !current)
        }}
      >
        <span>{t('common.actions')}</span>
        <svg className={`row-actions-chevron ${open ? 'is-open' : ''}`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="row-actions-menu" role="menu" style={menuPosition ?? undefined}>
          {actions.map((action) => (
            <button
              key={action.value}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                void action.run()
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
