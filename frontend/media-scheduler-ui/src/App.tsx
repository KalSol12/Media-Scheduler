import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState, type ReactNode } from 'react'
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

type NavigationItem = { to: string; label: string; mark: string }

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

function Shell() {
  const { user, isAdmin, logout } = useAuth()
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )
  const sidebarRef = useRef<HTMLElement>(null)
  const sidebarToggleRef = useRef<HTMLButtonElement>(null)
  const previousSidebarOpen = useRef(sidebarOpen)

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 1024px)')
    const syncSidebar = (event: MediaQueryListEvent) => setSidebarOpen(event.matches)
    desktopQuery.addEventListener('change', syncSidebar)
    return () => desktopQuery.removeEventListener('change', syncSidebar)
  }, [])

  useEffect(() => {
    if (!sidebarOpen) return
    const sidebar = sidebarRef.current
    if (!sidebar) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
        return
      }
      if (window.matchMedia('(min-width: 1024px)').matches || event.key !== 'Tab') return

      const focusableElements = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0)
      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (!firstElement || !lastElement) return

      if (!sidebar.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? lastElement : firstElement).focus()
      } else if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  useEffect(() => {
    const mobileViewport = window.matchMedia('(max-width: 1023px)').matches
    if (mobileViewport && sidebarOpen && !previousSidebarOpen.current) {
      sidebarRef.current?.querySelector<HTMLElement>('.app-nav-link')?.focus()
    } else if (mobileViewport && !sidebarOpen && previousSidebarOpen.current) {
      sidebarToggleRef.current?.focus()
    }
    previousSidebarOpen.current = sidebarOpen
  }, [sidebarOpen])

  const primaryItems: NavigationItem[] = [
    { to: '/schedules', label: t('nav.schedules'), mark: 'SC' },
    { to: '/calendar', label: t('nav.calendar'), mark: 'CA' },
  ]
  const managementItems: NavigationItem[] = isAdmin
    ? [
        { to: '/approvals', label: t('nav.approvals'), mark: 'AP' },
        { to: '/programs', label: t('nav.programs'), mark: 'PR' },
        { to: '/locations', label: t('nav.locations'), mark: 'LO' },
        { to: '/employees', label: t('nav.employees'), mark: 'EM' },
        { to: '/role-assignments', label: t('nav.roleAssignments'), mark: 'RA' },
        { to: '/audit', label: t('nav.audit'), mark: 'AU' },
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
        onClick={() => {
          if (window.matchMedia('(max-width: 1023px)').matches) setSidebarOpen(false)
        }}
        className={({ isActive }) =>
          `app-nav-link ${isActive || (item.to === '/schedules' && pathname === '/') ? 'is-active' : ''}`
        }
      >
        <span className="app-nav-mark" aria-hidden="true">{item.mark}</span>
        <span>{item.label}</span>
      </NavLink>
    ))

  return (
    <div className={`app-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <aside
        ref={sidebarRef}
        id="app-sidebar"
        className={`app-sidebar print-hidden ${sidebarOpen ? 'is-open' : 'is-closed'}`}
        aria-label={t('common.appName')}
      >
        <div className="app-brand">
          <span className="app-brand-mark">MS</span>
          <span className="app-brand-name">{t('common.appName')}</span>
          <button
            type="button"
            className="app-sidebar-dismiss"
            onClick={() => setSidebarOpen(false)}
            aria-label={t('common.closeSidebar')}
          >
            ×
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
              ref={sidebarToggleRef}
              type="button"
              className="app-sidebar-toggle"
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
