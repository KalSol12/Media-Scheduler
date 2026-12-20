import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getActiveAnnouncements } from '../api/client'
import { AnnouncementCategory, type Announcement } from '../api/types'
import Modal from './Modal'

const POPUP_KEY = 'announcement_popup_seen'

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
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  // Id of the announcement already shown as a popup during this session.
  const [popupSeen, setPopupSeen] = useState<number | null>(null)

  useEffect(() => {
    // Remember which announcement already popped up in this session
    const seen = sessionStorage.getItem(POPUP_KEY)
    if (seen) setPopupSeen(Number(seen))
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

  // A celebration always takes the popup; otherwise fall back to the most
  // recently created announcement.
  const celebration = announcements.find(
    (a) => a.category === AnnouncementCategory.Celebration,
  )
  const newest = announcements.reduce<Announcement | null>(
    (latest, item) => (!latest || item.id > latest.id ? item : latest),
    null,
  )
  const popup = celebration ?? newest

  const showPopup = popup !== null && popupSeen !== popup.id

  const closePopup = () => {
    if (!popup) return
    setPopupSeen(popup.id)
    sessionStorage.setItem(POPUP_KEY, String(popup.id))
  }

  if (announcements.length === 0) return null

  return (
    <>
      <div className="announcement-banner-container">
        {announcements.map((announcement) => {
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
            </div>
          )
        })}
      </div>

      {showPopup && popup && (
        <Modal
          title={t('announcements.popupTitle')}
          closeLabel={t('common.close')}
          size="details"
          onClose={closePopup}
        >
          <div
            className={`announcement-banner announcement-banner--${categoryKey(popup.category)}`}
          >
            <span className="announcement-banner-icon" aria-hidden="true">
              <CategoryIcon category={popup.category} />
            </span>
            <div className="announcement-banner-content">
              <strong className="announcement-banner-title">{popup.title}</strong>
              <span className="announcement-banner-message">{popup.message}</span>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
