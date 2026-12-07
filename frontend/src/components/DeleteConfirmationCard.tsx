import type { ReactNode } from 'react'

export default function DeleteConfirmationCard({
  title,
  description,
  cancelLabel,
  confirmLabel,
  busyLabel,
  busy = false,
  onCancel,
  onConfirm,
}: {
  title: string
  description: ReactNode
  cancelLabel: string
  confirmLabel: string
  busyLabel?: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="user-details-card user-removal-card">
      <div className="user-removal-illustration" aria-hidden="true">
        <span>
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>
      <section className="user-removal-copy" aria-live="polite">
        <h3>{title}</h3>
        {description}
      </section>
      <div className="user-removal-actions">
        <button type="button" className="app-button app-button--secondary" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="app-button app-button--danger user-removal-confirm" disabled={busy} onClick={onConfirm}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  )
}
