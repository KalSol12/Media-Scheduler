import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useEffect, useState, type ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth/AuthContext'
import LanguageSwitcher from './components/LanguageSwitcher'
import ApprovalsPage from './pages/ApprovalsPage'
import AuditPage from './pages/AuditPage'
import CalendarPage from './pages/CalendarPage'
import DaySchedulePage from './pages/DaySchedulePage'
import EmployeesPage from './pages/EmployeesPage'
import LocationsPage from './pages/LocationsPage'
import LoginPage from './pages/LoginPage'
import PrintSchedulePage from './pages/PrintSchedulePage'
import ProgramsPage from './pages/ProgramsPage'
import RoleAssignmentsPage from './pages/RoleAssignmentsPage'
import SchedulesPage from './pages/SchedulesPage'

type NavIconName =
  | 'schedules'
  | 'calendar'
  | 'approvals'
  | 'programs'
  | 'locations'
  | 'employees'
  | 'roleAssignments'
  | 'audit'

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
    case 'employees':
      return (
        <svg {...props}>
          <circle cx="9" cy="8.5" r="3.2" />
          <path d="M3.5 19c.6-2.9 2.9-4.5 5.5-4.5s4.9 1.6 5.5 4.5" />
          <path d="M16.5 6.5a2.6 2.6 0 0 1 0 5M17.5 14.8c1.9.5 3.3 1.9 3.7 4.2" />
        </svg>
      )
    case 'roleAssignments':
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 4.6-2.9 8.4-7 10-4.1-1.6-7-5.4-7-10V6l7-3z" />
          <path d="M9.5 12l1.8 1.8 3.4-3.6" />
        </svg>
      )
    case 'audit':
      return (
        <svg {...props}>
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
      )
  }
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  if (loading)
    return (
      <div className="app-loading-screen" role="status">
        <span className="app-loading-mark">MS</span>
        <span>{t('common.loading')}</span>
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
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

function Shell() {
  const { user, isAdmin, logout } = useAuth()
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const syncSidebar = (event: MediaQueryListEvent) => setSidebarOpen(event.matches)
    desktopQuery.addEventListener('change', syncSidebar)
    return () => desktopQuery.removeEventListener('change', syncSidebar)
  }, [])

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

  const primaryItems: NavigationItem[] = [
    { to: '/schedules', label: t('nav.schedules'), icon: 'schedules' },
    { to: '/calendar', label: t('nav.calendar'), icon: 'calendar' },
  ]
  const managementItems: NavigationItem[] = isAdmin
    ? [
      { to: '/approvals', label: t('nav.approvals'), icon: 'approvals' },
      { to: '/programs', label: t('nav.programs'), icon: 'programs' },
      { to: '/locations', label: t('nav.locations'), icon: 'locations' },
      { to: '/employees', label: t('nav.employees'), icon: 'employees' },
      { to: '/role-assignments', label: t('nav.roleAssignments'), icon: 'roleAssignments' },
      { to: '/audit', label: t('nav.audit'), icon: 'audit' },
    ]
    : []
  const activeItem = [...primaryItems, ...managementItems].find((item) => pathname === item.to)
  const pageTitle = pathname.startsWith('/schedule/day/')
    ? t('pages.calendar')
    : pathname.startsWith('/print/schedule')
      ? t('pages.printSchedule')
      : activeItem?.label ?? t('nav.schedules')

  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const renderLinks = (items: NavigationItem[]) =>
    items.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/schedules'}
        title={!sidebarOpen ? item.label : undefined}
        aria-label={item.label}
        onClick={() => {
          if (window.matchMedia('(max-width: 1023px)').matches) setSidebarOpen(false)
        }}
        className={({ isActive }) =>
          `app-nav-link ${isActive || (item.to === '/schedules' && pathname === '/') ? 'is-active' : ''}`
        }
      >
        <span className="app-nav-mark" aria-hidden="true">
          <NavIcon name={item.icon} />
        </span>
        <span className="app-nav-label">{item.label}</span>
      </NavLink>
    ))

  return (
    <div className={`app-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <aside
        id="app-sidebar"
        className={`app-sidebar print-hidden ${sidebarOpen ? 'is-open' : 'is-closed'}`}
        aria-label={t('common.appName')}
      >
        <div className="app-brand">
          <span className="app-brand-mark">MS</span>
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
            <span className="expand-mark-text">MS</span>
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
          </button>
        </div>

        <nav aria-label={t('common.appName')} className="app-sidebar-nav">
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
          <div className="app-profile-card">
            <span className="app-avatar" aria-hidden="true">{initials}</span>
            <span className="app-profile-copy">
              <span className="app-profile-name">{user?.fullName}</span>
              <span className="app-profile-role">
                {isAdmin ? t('common.admin') : t('common.teamMember')}
              </span>
            </span>
            <button
              type="button"
              onClick={logout}
              className="app-signout-button"
              aria-label={t('common.signOut')}
              title={t('common.signOut')}
            >
              <span aria-hidden="true">↗</span>
            </button>
          </div>
        </div>
      </aside>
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
              <span className="app-menu-icon" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </button>
            <div className="app-mobile-brand">
              <span className="app-brand-mark">MS</span>
              <span className="app-brand-name">{t('common.appName')}</span>
            </div>
            <div className="app-breadcrumbs">
              <span>{t('common.appName')}</span>
              <span aria-hidden="true">/</span>
              <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="app-topbar-actions">
            <LanguageSwitcher />
            <span className="app-topbar-divider" aria-hidden="true" />
            <span className="app-topbar-user">
              <span className="app-avatar app-avatar--small" aria-hidden="true">{initials}</span>
              <span>{user?.fullName}</span>
            </span>
            <button type="button" onClick={logout} className="app-topbar-signout">
              {t('common.signOut')}
            </button>
          </div>
        </header>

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
              element={
                <RequireAuth>
                  <EmployeesPage />
                </RequireAuth>
              }
            />
            <Route
              path="/role-assignments"
              element={
                <RequireAuth>
                  <RoleAssignmentsPage />
                </RequireAuth>
              }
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
                  <PrintSchedulePage />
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
