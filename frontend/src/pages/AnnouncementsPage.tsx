import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import EcDateFilter from '../components/EcDateFilter'
import Modal from '../components/Modal'
import DeleteConfirmationCard from '../components/DeleteConfirmationCard'
import {
  createAnnouncement,
  deleteAnnouncement,
  getAllAnnouncements,
  updateAnnouncement,
} from '../api/client'
import {
  AnnouncementCategory,
  AnnouncementPriority,
  type Announcement,
} from '../api/types'
import {
  ecLabel,
  fromEthiopic,
  utcToEthiopic,
  type EcDate,
} from '../utils/ethiopian'

type CategoryKey = 'general' | 'celebration' | 'urgent'
type PriorityKey = 'low' | 'medium' | 'high'
type StatusKey = 'active' | 'scheduled' | 'expired' | 'inactive'

const CATEGORY_OPTIONS: { value: AnnouncementCategory; key: CategoryKey }[] = [
  { value: AnnouncementCategory.General, key: 'general' },
  { value: AnnouncementCategory.Celebration, key: 'celebration' },
  { value: AnnouncementCategory.Urgent, key: 'urgent' },
]

const PRIORITY_OPTIONS: { value: AnnouncementPriority; key: PriorityKey }[] = [
  { value: AnnouncementPriority.Low, key: 'low' },
  { value: AnnouncementPriority.Medium, key: 'medium' },
  { value: AnnouncementPriority.High, key: 'high' },
]

const categoryKeyOf = (category: AnnouncementCategory): CategoryKey =>
  category === AnnouncementCategory.Celebration
    ? 'celebration'
    : category === AnnouncementCategory.Urgent
      ? 'urgent'
      : 'general'

const priorityKeyOf = (priority: AnnouncementPriority): PriorityKey =>
  priority === AnnouncementPriority.High
    ? 'high'
    : priority === AnnouncementPriority.Low
      ? 'low'
      : 'medium'

const statusOf = (a: Announcement): StatusKey => {
  if (!a.isActive) return 'inactive'
  const now = Date.now()
  if (new Date(a.startDate).getTime() > now) return 'scheduled'
  if (new Date(a.endDate).getTime() < now) return 'expired'
  return 'active'
}

// Ethiopian picker uses whole days; start dates sit at midnight UTC while end
// dates span the full day so an announcement stays visible through its last day.
const isoToEc = (iso: string): EcDate | null => {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) ? utcToEthiopic(date) : null
}

const ecToIso = (ec: EcDate | null, endOfDay = false): string => {
  if (!ec) return ''
  const date = fromEthiopic(ec)
  if (endOfDay) date.setUTCHours(23, 59, 59, 999)
  return date.toISOString()
}

interface FormState {
  title: string
  message: string
  category: AnnouncementCategory
  priority: AnnouncementPriority
  startDate: string
  endDate: string
  isActive: boolean
}

const emptyForm = (): FormState => ({
  title: '',
  message: '',
  category: AnnouncementCategory.General,
  priority: AnnouncementPriority.Medium,
  startDate: '',
  endDate: '',
  isActive: true,
})

export default function AnnouncementsPage() {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const [rows, setRows] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await getAllAnnouncements())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const startCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setError(null)
    setShowForm(true)
  }

  const startEdit = (announcement: Announcement) => {
    setEditing(announcement)
    setForm({
      title: announcement.title,
      message: announcement.message,
      category: announcement.category,
      priority: announcement.priority,
      startDate: announcement.startDate,
      endDate: announcement.endDate,
      isActive: announcement.isActive,
    })
    setError(null)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.startDate || !form.endDate) {
      setError(t('announcements.datesRequired'))
      return
    }
    if (new Date(form.startDate) >= new Date(form.endDate)) {
      setError(t('announcements.invalidRange'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload = {
        title: form.title.trim(),
        message: form.message.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        priority: form.priority,
        category: form.category,
      }
      if (editing) {
        await updateAnnouncement(editing.id, { ...payload, isActive: form.isActive })
      } else {
        await createAnnouncement(payload)
      }
      closeForm()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteAnnouncement(pendingDelete.id)
      setPendingDelete(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
      setPendingDelete(null)
    }
  }

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{t('nav.announcements')}</h1>
          <p className="page-subtitle">
            {t('announcements.subtitle', { count: rows.length })}
          </p>
        </div>
        <div className="page-heading-actions">
          <button
            type="button"
            className="app-button app-button--primary"
            onClick={startCreate}
          >
            <span aria-hidden="true">+</span>
            {t('announcements.addNew')}
          </button>
        </div>
      </div>

      {error && !showForm && (
        <div role="alert" className="app-alert app-alert--error">
          {error}
        </div>
      )}

      {showForm && (
        <Modal
          title={
            editing
              ? t('announcements.editTitle')
              : t('announcements.createTitle')
          }
          closeLabel={t('common.close')}
          size="form"
          onClose={closeForm}
        >
          <form className="announcement-form" onSubmit={handleSubmit}>
            {error && (
              <div role="alert" className="app-alert app-alert--error">
                {error}
              </div>
            )}

            <label className="announcement-field announcement-field--full">
              <span>{t('announcements.titleLabel')}</span>
              <input
                type="text"
                required
                maxLength={200}
                value={form.title}
                placeholder={t('announcements.titlePlaceholder')}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>

            <label className="announcement-field announcement-field--full">
              <span>{t('announcements.messageLabel')}</span>
              <textarea
                required
                rows={3}
                maxLength={1000}
                value={form.message}
                placeholder={t('announcements.messagePlaceholder')}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </label>

            <div className="announcement-field announcement-field--full">
              <span>{t('announcements.categoryLabel')}</span>
              <div
                className="announcement-segmented"
                role="radiogroup"
                aria-label={t('announcements.categoryLabel')}
              >
                {CATEGORY_OPTIONS.map((option) => {
                  const active = form.category === option.value
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`announcement-segment announcement-segment--${option.key} ${active ? 'is-active' : ''}`}
                      onClick={() => setForm({ ...form, category: option.value })}
                    >
                      <span className="announcement-segment-dot" aria-hidden="true" />
                      {t(`announcements.category.${option.key}`)}
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="announcement-field">
              <span>{t('announcements.startDateLabel')}</span>
              <EcDateFilter
                value={isoToEc(form.startDate)}
                onChange={(ec) => setForm({ ...form, startDate: ecToIso(ec) })}
                placeholder={t('announcements.startDatePlaceholder')}
                clearable={false}
              />
            </label>

            <label className="announcement-field">
              <span>{t('announcements.endDateLabel')}</span>
              <EcDateFilter
                value={isoToEc(form.endDate)}
                onChange={(ec) => setForm({ ...form, endDate: ecToIso(ec, true) })}
                placeholder={t('announcements.endDatePlaceholder')}
                clearable={false}
              />
            </label>

            <label className="announcement-field">
              <span>{t('announcements.priorityLabel')}</span>
              <select
                value={form.priority}
                onChange={(e) =>
                  setForm({
                    ...form,
                    priority: Number(e.target.value) as AnnouncementPriority,
                  })
                }
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.key} value={option.value}>
                    {t(`announcements.priority.${option.key}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="announcement-field announcement-field--inline">
              <span>{t('announcements.activeLabel')}</span>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
            </label>

            <div className="announcement-form-actions">
              <button
                type="submit"
                className="app-button app-button--primary"
                disabled={saving}
              >
                {saving
                  ? t('common.saving')
                  : editing
                    ? t('common.update')
                    : t('common.create')}
              </button>
              <button
                type="button"
                className="app-button app-button--secondary"
                onClick={closeForm}
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {loading ? (
        <div className="surface-card announcement-empty">{t('common.loading')}</div>
      ) : rows.length === 0 ? (
        <div className="surface-card announcement-empty">
          <div className="table-empty-state" role="status">
            <span className="table-empty-mark" aria-hidden="true">
              <img src="/mk-logo.png" alt="" />
            </span>
            <div className="announcement-empty-copy">
              <strong>{t('announcements.emptyTitle')}</strong>
              <p>{t('announcements.emptyHint')}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="announcement-grid">
          {rows.map((announcement) => {
            const category = categoryKeyOf(announcement.category)
            const priority = priorityKeyOf(announcement.priority)
            const status = statusOf(announcement)
            const start = isoToEc(announcement.startDate)
            const end = isoToEc(announcement.endDate)
            return (
              <article
                key={announcement.id}
                className={`announcement-card announcement-card--${category}`}
              >
                <div className="announcement-card-top">
                  <span
                    className={`announcement-status announcement-status--${status}`}
                  >
                    {t(`announcements.status.${status}`)}
                  </span>
                </div>

                <h3 className="announcement-card-title">{announcement.title}</h3>
                <p className="announcement-card-message">{announcement.message}</p>

                <div className="announcement-card-meta">
                  <span
                    className={`announcement-priority announcement-priority--${priority}`}
                  >
                    <span
                      className="announcement-priority-dot"
                      aria-hidden="true"
                    />
                    {t(`announcements.priority.${priority}`)}
                  </span>
                  <span className="announcement-date-range">
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="3"
                        y="4"
                        width="18"
                        height="17"
                        rx="3"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M8 2v4M16 2v4M3 10h18"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    {start && end
                      ? `${ecLabel(start, monthNames)} – ${ecLabel(end, monthNames)}`
                      : '—'}
                  </span>
                </div>

                <div className="announcement-card-actions">
                  <button
                    type="button"
                    className="announcement-icon-btn"
                    onClick={() => startEdit(announcement)}
                    aria-label={t('common.edit')}
                    title={t('common.edit')}
                  >
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="m14 5 5 5M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="announcement-icon-btn is-danger"
                    onClick={() => setPendingDelete(announcement)}
                    aria-label={t('common.delete')}
                    title={t('common.delete')}
                  >
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {pendingDelete && (
        <Modal
          title={t('common.delete')}
          closeLabel={t('common.close')}
          size="details"
          onClose={() => setPendingDelete(null)}
        >
          <DeleteConfirmationCard
            title={t('common.delete')}
            description={<p>{t('announcements.deleteConfirm')}</p>}
            cancelLabel={t('common.cancel')}
            confirmLabel={t('common.delete')}
            onCancel={() => setPendingDelete(null)}
            onConfirm={() => void handleDelete()}
          />
        </Modal>
      )}
    </div>
  )
}
