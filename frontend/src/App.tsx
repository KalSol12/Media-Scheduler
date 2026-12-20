import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth/AuthContext'
import LanguageSwitcher from './components/LanguageSwitcher'
import { AnnouncementBanner } from './components/AnnouncementBanner'
import ApprovalsPage from './pages/ApprovalsPage'
import AuditPage from './pages/AuditPage'
import CalendarPage from './pages/CalendarPage'
import DaySchedulePage from './pages/DaySchedulePage'
import LocationsPage from './pages/LocationsPage'
import LoginPage from './pages/LoginPage'
import PrintSchedulePage from './pages/PrintSchedulePage'
import ProgramsPage from './pages/ProgramsPage'
import SchedulesPage from './pages/SchedulesPage'
import UsersPage from './pages/UsersPage'
import AnnouncementsPage from './pages/AnnouncementsPage'
import { PersonnelRole } from './api/types'

type NavIconName =
  | 'schedules'
  | 'calendar'
  | 'approvals'
  | 'programs'
  | 'locations'
  | 'users'
  | 'audit'
  | 'announcements'

type NavigationItem = { to: string; label: string; icon: NavIconName }

function NavIcon({ name }: { name: NavIconName }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  switch (name) {
    case 'schedules':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
          <path d="M9 15l2 2 4-4" />
        </svg>
      )
    case 'calendar':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
        </svg>
      )
    case 'approvals':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 12.5l2 2 4.5-4.5" />
        </svg>
      )
    case 'programs':
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M10 9.5l5 2.5-5 2.5v-5z" />
        </svg>
      )
    case 'locations':
      return (
        <svg {...props}>
          <path d="M12 21s6-5.3 6-10.5a6 6 0 1 0-12 0C6 15.7 12 21 12 21z" />
          <circle cx="12" cy="10.5" r="2.2" />
        </svg>
      )
    case 'users':
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />
          <path d="M17.5 4.5l1.5 1.5 3-3" />
        </svg>
      )
    case 'audit':
      return (
        <svg {...props}>
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
      )
    case 'announcements':
      return (
        <svg {...props}>
          <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
      )
    default:
      return null
  }
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  if (loading)
    return (
      <div className="app-loading-screen" role="status">
        <span className="app-loading-mark"><img src="/mk-logo.png" alt="" /></span>
        <span>{t('common.loading')}</span>
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <Navigate to="/schedules" replace />
  return <>{children}</>
}

function PanelLeftSvg({ arrow }: { arrow?: 'left' | 'right' }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M9 3v18" />
      {arrow === 'left' && <path d="M16 15l-3-3 3-3" />}
      {arrow === 'right' && <path d="M14 9l3 3-3 3" />}
    </svg>
  )
}

function CloseSvg() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

function SignOutSvg() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  )
}

function ChevronRightSvg() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  )
}

function Shell() {
  const { user, isAdmin, logout } = useAuth()
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )
  const [navTooltip, setNavTooltip] = useState<{
    label: string
    top: number
    left: number
    pathname: string
  } | null>(null)
  const [accountMenuPos, setAccountMenuPos] = useState<{
    bottom: number
    left: number
    width: number
    pathname: string
  } | null>(null)
  const profileBtnRef = useRef<HTMLButtonElement>(null)
  const accountCardRef = useRef<HTMLDivElement>(null)
  const accountOpen = accountMenuPos !== null && accountMenuPos.pathname === pathname

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const syncSidebar = (event: MediaQueryListEvent) => {
      setSidebarOpen(event.matches)
      setNavTooltip(null)
      setAccountMenuPos(null)
    }
    desktopQuery.addEventListener('change', syncSidebar)
    return () => desktopQuery.removeEventListener('change', syncSidebar)
  }, [])

  useEffect(() => {
    if (!accountOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        !accountCardRef.current?.contains(target) &&
        !profileBtnRef.current?.contains(target)
      ) {
        setAccountMenuPos(null)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuPos(null)
      }
    }
    const handleResize = () => setAccountMenuPos(null)
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [accountOpen])

  useEffect(() => {
    if (!sidebarOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        window.matchMedia('(max-width: 1023px)').matches
      ) {
        setSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [sidebarOpen])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mobileQuery = window.matchMedia('(max-width: 1023px)')
    const syncScrollLock = () => {
      document.body.style.overflow = sidebarOpen && mobileQuery.matches ? 'hidden' : ''
    }
    syncScrollLock()
    mobileQuery.addEventListener('change', syncScrollLock)
    return () => {
      mobileQuery.removeEventListener('change', syncScrollLock)
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  const primaryItems: NavigationItem[] = [
    { to: '/schedules', label: t('nav.schedules'), icon: 'schedules' },
    { to: '/calendar', label: t('nav.calendar'), icon: 'calendar' },
  ]
  const managementItems: NavigationItem[] = isAdmin
    ? [
      { to: '/approvals', label: t('nav.approvals'), icon: 'approvals' },
      { to: '/programs', label: t('nav.programs'), icon: 'programs' },
      { to: '/locations', label: t('nav.locations'), icon: 'locations' },
      { to: '/users', label: t('nav.users'), icon: 'users' },
      { to: '/announcements', label: t('nav.announcements'), icon: 'announcements' },
      { to: '/audit', label: t('nav.audit'), icon: 'audit' },
    ]
    : []

  const isNavItemActive = (to: string) => {
    if (to === '/schedules')
      return pathname === '/' || pathname === '/schedules' || pathname.startsWith('/schedule/day/')
    if (to === '/calendar') return pathname === '/calendar'
    return pathname === to || pathname.startsWith(`${to}/`)
  }

  const activeItem = [...primaryItems, ...managementItems].find((item) => isNavItemActive(item.to))
  const pageTitle = pathname.startsWith('/print/schedule')
    ? t('pages.printSchedule')
    : activeItem?.label ?? t('nav.schedules')

  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const loginRoleBadge = isAdmin
    ? t('common.admin')
    : user?.roles.includes('Manager')
      ? t('roles.manager')
      : user?.roles.includes('AssistantManager')
        ? t('roles.assistantManager')
        : t('common.teamMember')
  const workRoleLabels: Record<number, string> = {
    [PersonnelRole.Reporter]: t('roles.reporter'),
    [PersonnelRole.Cameraman]: t('roles.cameraman'),
    [PersonnelRole.Director]: t('roles.director'),
  }
  const roleBadge = [
    loginRoleBadge,
    ...(user?.workRoles ?? [])
      .map((role) => workRoleLabels[role])
      .filter((role): role is string => Boolean(role)),
  ].join(' · ')

  const showCollapsedTooltip = (el: HTMLElement, label: string) => {
    if (sidebarOpen || accountOpen || !window.matchMedia('(min-width: 1024px)').matches) return
    const rect = el.getBoundingClientRect()
    setNavTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
      pathname,
    })
  }

  const toggleAccountMenu = () => {
    if (accountOpen) {
      setAccountMenuPos(null)
      return
    }
    const btn = profileBtnRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const isCollapsedDesktop = !sidebarOpen && window.matchMedia('(min-width: 1024px)').matches
    if (isCollapsedDesktop) {
      const cardWidth = Math.min(256, window.innerWidth - 24)
      setAccountMenuPos({
        bottom: Math.max(12, window.innerHeight - rect.bottom),
        left: Math.min(rect.right + 12, window.innerWidth - cardWidth - 12),
        width: cardWidth,
        pathname,
      })
    } else {
      const cardWidth = Math.min(Math.max(rect.width, 248), window.innerWidth - 24)
      setAccountMenuPos({
        bottom: Math.max(12, window.innerHeight - rect.top + 10),
        left: Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12)),
        width: cardWidth,
        pathname,
      })
    }
    setNavTooltip(null)
  }

  const renderLinks = (items: NavigationItem[]) =>
    items.map((item) => {
      const active = isNavItemActive(item.to)
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/schedules'}
          title={!sidebarOpen ? item.label : undefined}
          aria-label={item.label}
          aria-current={active ? 'page' : undefined}
          onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
          onMouseLeave={() => setNavTooltip(null)}
          onFocus={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
          onBlur={() => setNavTooltip(null)}
          onClick={() => {
            setNavTooltip(null)
            if (window.matchMedia('(max-width: 1023px)').matches) setSidebarOpen(false)
          }}
          className={`app-nav-link ${active ? 'is-active' : ''}`}
        >
          <span className="app-nav-mark" aria-hidden="true">
            <NavIcon name={item.icon} />
          </span>
          <span className="app-nav-label">{item.label}</span>
        </NavLink>
      )
    })

  return (
    <div className={`app-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <aside
        id="app-sidebar"
        className={`app-sidebar print-hidden ${sidebarOpen ? 'is-open' : 'is-closed'}`}
        aria-label={t('common.appName')}
      >
        <div className="app-brand">
          <span className="app-brand-mark"><img src="/mk-logo.png" alt="" /></span>
          <span className="app-brand-name">{t('common.appName')}</span>
          <button
            type="button"
            className="app-sidebar-expand-btn"
            onClick={() => setSidebarOpen(true)}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            aria-label={t('common.openSidebar')}
            title={t('common.openSidebar')}
          >
            <span className="expand-mark-text"><img src="/mk-logo.png" alt="" /></span>
            <span className="expand-mark-icon">
              <PanelLeftSvg arrow="right" />
            </span>
          </button>
          <button
            type="button"
            className="app-sidebar-panel-btn"
            onClick={() => setSidebarOpen(false)}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            aria-label={t('common.closeSidebar')}
            title={t('common.closeSidebar')}
          >
            <span className="panel-icon-default">
              <PanelLeftSvg />
            </span>
            <span className="panel-icon-hover">
              <PanelLeftSvg arrow="left" />
            </span>
            <span className="panel-icon-mobile">
              <CloseSvg />
            </span>
          </button>
        </div>

        <nav
          aria-label={t('common.appName')}
          className="app-sidebar-nav"
          onScroll={() => setNavTooltip(null)}
        >
          <div className="app-nav-section">
            <p className="app-nav-section-title">{t('nav.workspace')}</p>
            {renderLinks(primaryItems)}
          </div>
          {managementItems.length > 0 && (
            <div className="app-nav-section">
              <p className="app-nav-section-title">{t('nav.management')}</p>
              {renderLinks(managementItems)}
            </div>
          )}
        </nav>

        <div className="app-sidebar-footer">
          <button
            ref={profileBtnRef}
            type="button"
            onClick={toggleAccountMenu}
            onMouseEnter={(e) => {
              if (!sidebarOpen) showCollapsedTooltip(e.currentTarget, user?.fullName ?? t('common.teamMember'))
            }}
            onMouseLeave={() => setNavTooltip(null)}
            className={`app-profile-card ${accountOpen ? 'is-open' : ''}`}
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            aria-label={user?.fullName ?? t('common.teamMember')}
          >
            <span className="app-avatar" aria-hidden="true">{initials}</span>
            <span className="app-profile-copy">
              <span className="app-profile-name">{user?.fullName}</span>
              <span className="app-profile-role">
                {roleBadge}
              </span>
            </span>
            <span className="app-profile-chevron" aria-hidden="true">
              <ChevronRightSvg />
            </span>
          </button>
        </div>
      </aside>
      {accountOpen && accountMenuPos && (
        <div
          ref={accountCardRef}
          className="app-account-popover print-hidden"
          role="menu"
          aria-label={user?.fullName ?? t('common.teamMember')}
          style={{
            bottom: accountMenuPos.bottom,
            left: accountMenuPos.left,
            width: accountMenuPos.width,
          }}
        >
          <div className="app-account-header">
            <span className="app-avatar app-avatar--card" aria-hidden="true">{initials}</span>
            <div className="app-account-identity">
              <span className="app-account-name">{user?.fullName}</span>
              <span className="app-account-meta">
                {user?.email || roleBadge}
              </span>
            </div>
            <span className="app-account-badge">
              {roleBadge}
            </span>
          </div>

          <div className="app-account-divider" role="separator" />

          <div className="app-account-group">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAccountMenuPos(null)
                logout()
              }}
              className="app-account-item app-account-item--danger"
            >
              <span className="app-account-item-icon" aria-hidden="true">
                <SignOutSvg />
              </span>
              <span className="app-account-item-label">{t('common.signOut')}</span>
            </button>
          </div>
        </div>
      )}
      {navTooltip && !sidebarOpen && !accountOpen && navTooltip.pathname === pathname && (
        <div
          className="app-nav-tooltip print-hidden"
          role="tooltip"
          style={{ top: navTooltip.top, left: navTooltip.left }}
        >
          {navTooltip.label}
        </div>
      )}
      {sidebarOpen && (
        <button
          type="button"
          className="app-sidebar-backdrop print-hidden"
          aria-label={t('common.closeSidebar')}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="app-main-column">
        <header className="app-topbar print-hidden">
          <div className="app-topbar-context">
            <button
              type="button"
              className="app-sidebar-toggle app-mobile-toggle"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              aria-label={sidebarOpen ? t('common.closeSidebar') : t('common.openSidebar')}
              title={sidebarOpen ? t('common.closeSidebar') : t('common.openSidebar')}
            >
              <span className={`app-menu-icon ${sidebarOpen ? 'is-open' : ''}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </button>
            <div className="app-mobile-brand">
              <span className="app-brand-mark"><img src="/mk-logo.png" alt="" /></span>
              <span className="app-brand-name">{t('common.appName')}</span>
              <span className="app-mobile-page-sep" aria-hidden="true">/</span>
              <strong className="app-mobile-page">{pageTitle}</strong>
            </div>
            <div className="app-breadcrumbs">
              <span>{t('common.appName')}</span>
              <span aria-hidden="true">/</span>
              <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="app-topbar-actions">
            <LanguageSwitcher />
          </div>
        </header>

        <AnnouncementBanner />

        <main className="app-main">
          <Routes>
            <Route
              path="/"
              element={
                <RequireAuth>
                  <SchedulesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/schedules"
              element={
                <RequireAuth>
                  <SchedulesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/programs"
              element={
                <RequireAuth>
                  <ProgramsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/locations"
              element={
                <RequireAuth>
                  <LocationsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/employees"
              element={<Navigate to="/users" replace />}
            />
            <Route
              path="/users"
              element={
                <RequireAuth>
                  <UsersPage />
                </RequireAuth>
              }
            />
            <Route
              path="/announcements"
              element={
                <RequireAdmin>
                  <AnnouncementsPage />
                </RequireAdmin>
              }
            />
            <Route
              path="/role-assignments"
              element={<Navigate to="/users" replace />}
            />
            <Route
              path="/calendar"
              element={
                <RequireAuth>
                  <CalendarPage />
                </RequireAuth>
              }
            />
            <Route
              path="/schedule/day/:ymd"
              element={
                <RequireAuth>
                  <DaySchedulePage />
                </RequireAuth>
              }
            />
            <Route
              path="/print/schedule"
              element={
                <RequireAuth>
                  <RequireAdmin>
                    <PrintSchedulePage />
                  </RequireAdmin>
                </RequireAuth>
              }
            />
            <Route
              path="/approvals"
              element={
                <RequireAuth>
                  <ApprovalsPage />
                </RequireAuth>
              }
            />
            <Route
              path="/audit"
              element={
                <RequireAuth>
                  <AuditPage />
                </RequireAuth>
              }
            />
          </Routes>
        </main>
      </div>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Shell />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App