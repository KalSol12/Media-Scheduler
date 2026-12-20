import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getActiveAnnouncements } from '../api/client'
import { AnnouncementCategory, type Announcement } from '../api/types'
import { useAuth } from '../auth/AuthContext'

const DISMISSAL_KEY = 'dismissed_announcements'

type CategoryKey = 'general' | 'celebration' | 'urgent'

const categoryKey = (category: Announcement['category']): CategoryKey =>
  category === AnnouncementCategory.Celebration
    ? 'celebration'
    : category === AnnouncementCategory.Urgent
      ? 'urgent'
      : 'general'

function CategoryIcon({ category }: { category: Announcement['category'] }) {
  if (category === AnnouncementCategory.Celebration) {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.2l1.5 3.3 3.3 1.5-3.3 1.5L12 12.8l-1.5-3.3L7.2 8l3.3-1.5L12 3.2Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 14.3l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7.7-1.6ZM6 13.8l.6 1.4 1.4.6-1.4.6L6 17.8l-.6-1.4L4 15.8l1.4-.6L6 13.8Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (category === AnnouncementCategory.Urgent) {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 8.4v4.4m0 3.2h.01M10.8 4.6 3.4 17.7c-.7 1.2.2 2.7 1.6 2.7h14c1.4 0 2.3-1.5 1.6-2.7L13.2 4.6c-.7-1.2-2.4-1.2-3.1 0Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M12 11v5.2m0-8.4h.01"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function AnnouncementBanner() {
  const { t } = useTranslation()
  const { isAdmin } = useAuth()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [dismissed, setDismissed] = useState<Set<number>>(new Set())

  useEffect(() => {
    // Load dismissed announcements from session storage
    const saved = sessionStorage.getItem(DISMISSAL_KEY)
    if (saved) {
      try {
        setDismissed(new Set(JSON.parse(saved)))
      } catch {
        // Ignore parse errors
      }
    }
  }, [])

  const fetchAnnouncements = async () => {
    try {
      const data = await getActiveAnnouncements()
      setAnnouncements(data)
    } catch {
      // Silently fail - announcements are non-critical
    }
  }

  useEffect(() => {
    fetchAnnouncements()
    // Refresh every 5 minutes
    const interval = setInterval(fetchAnnouncements, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  // Only administrators may hide a banner; everyone else always sees it.
  const handleDismiss = (id: number) => {
    const newDismissed = new Set(dismissed)
    newDismissed.add(id)
    setDismissed(newDismissed)
    sessionStorage.setItem(DISMISSAL_KEY, JSON.stringify([...newDismissed]))
  }

  const visibleAnnouncements = announcements.filter((a) => !dismissed.has(a.id))

  if (visibleAnnouncements.length === 0) return null

  return (
    <div className="announcement-banner-container">
      {visibleAnnouncements.map((announcement) => {
        const category = categoryKey(announcement.category)
        return (
          <div
            key={announcement.id}
            className={`announcement-banner announcement-banner--${category}`}
          >
            <span className="announcement-banner-icon" aria-hidden="true">
              <CategoryIcon category={announcement.category} />
            </span>
            <div className="announcement-banner-content">
              <strong className="announcement-banner-title">
                {announcement.title}
              </strong>
              <span className="announcement-banner-message">
                {announcement.message}
              </span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleDismiss(announcement.id)}
                className="announcement-banner-dismiss"
                aria-label={t('announcements.bannerDismiss')}
                title={t('announcements.bannerDismiss')}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
