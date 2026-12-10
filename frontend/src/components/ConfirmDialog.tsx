import { useTranslation } from 'react-i18next'

export type ConfirmDialogAction = 'delete' | 'submit' | 'withdraw' | 'approve' | 'reject' | 'close'

interface ConfirmDialogProps {
  isOpen: boolean
  action: ConfirmDialogAction
  title?: string
  description?: string
  itemName?: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}

export default function ConfirmDialog({
  isOpen,
  action,
  title,
  description,
  itemName,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useTranslation()

  if (!isOpen) return null

  const getActionTitle = (): string => {
    if (title) return title
    const actionTitles: Record<ConfirmDialogAction, string> = {
      delete: t('common.delete'),
      submit: t('schedules.submit'),
      withdraw: t('schedules.withdraw'),
      approve: t('approvals.approve'),
      reject: t('approvals.reject'),
      close: t('common.close'),
    }
    return actionTitles[action]
  }

  const getActionDescription = (): string => {
    if (description) return description
    const actionDescriptions: Record<ConfirmDialogAction, string> = {
      delete: itemName
        ? t('common.deleteConfirm', { item: itemName })
        : t('common.deleteConfirmDefault'),
      submit: t('schedules.submitConfirm'),
      withdraw: t('schedules.withdrawConfirm'),
      approve: t('approvals.approveConfirm'),
      reject: t('approvals.rejectConfirm'),
      close: t('common.closeConfirm'),
    }
    return actionDescriptions[action]
  }

  const getConfirmLabel = (): string => {
    const confirmLabels: Record<ConfirmDialogAction, string> = {
      delete: t('common.delete'),
      submit: t('schedules.submit'),
      withdraw: t('schedules.withdraw'),
      approve: t('approvals.approve'),
      reject: t('approvals.reject'),
      close: t('common.close'),
    }
    return confirmLabels[action]
  }

  const getBusyLabel = (): string => {
    const busyLabels: Record<ConfirmDialogAction, string> = {
      delete: t('common.deleting'),
      submit: t('schedules.submitting'),
      withdraw: t('schedules.withdrawing'),
      approve: t('approvals.approving'),
      reject: t('approvals.rejecting'),
      close: t('common.closing'),
    }
    return busyLabels[action]
  }

  const getButtonVariant = (): 'danger' | 'primary' | 'secondary' => {
    const variants: Record<ConfirmDialogAction, 'danger' | 'primary' | 'secondary'> = {
      delete: 'danger',
      submit: 'primary',
      withdraw: 'secondary',
      approve: 'primary',
      reject: 'danger',
      close: 'secondary',
    }
    return variants[action]
  }

  return (
    <div
      className="confirm-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div className="confirm-dialog surface-card" role="dialog" aria-modal="true">
        <div className="confirm-dialog-header">
          <div className="confirm-dialog-icon" aria-hidden="true">
            {action === 'delete' || action === 'reject' ? (
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
          <h2>{getActionTitle()}</h2>
          <button
            type="button"
            className="confirm-dialog-close"
            aria-label={t('common.close')}
            onClick={onCancel}
          >
            ×
          </button>
        </div>
        <div className="confirm-dialog-body">
          <p>{getActionDescription()}</p>
        </div>
        <div className="confirm-dialog-actions">
          <button
            type="button"
            className="app-button app-button--secondary"
            disabled={busy}
            onClick={onCancel}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={`app-button app-button--${getButtonVariant()}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? getBusyLabel() : getConfirmLabel()}
          </button>
        </div>
      </div>
    </div>
  )
}
