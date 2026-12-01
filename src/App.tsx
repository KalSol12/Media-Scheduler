import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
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

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
    isActive
      ? 'bg-white/15 text-white shadow-sm'
      : 'text-slate-300 hover:text-white hover:bg-white/10'
  }`

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        {t('common.loading')}
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function Shell() {
  const { user, isAdmin, logout } = useAuth()
  const { t } = useTranslation()

  const initials = (user?.fullName ?? '?')
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="print-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-5 h-16">
          <div className="flex items-center gap-2.5">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-500/20 ring-1 ring-indigo-400/40 text-indigo-300 font-bold text-sm">
              MS
            </span>
            <span className="font-semibold text-white tracking-tight">
              {t('common.appName')}
            </span>
          </div>
          <nav className="flex gap-1 overflow-x-auto">
            <NavLink to="/schedules" className={navLinkClass}>
              {t('nav.schedules')}
            </NavLink>
            <NavLink to="/calendar" className={navLinkClass}>
              {t('nav.calendar')}
            </NavLink>
            {isAdmin && (
              <>
                <NavLink to="/approvals" className={navLinkClass}>
                  {t('nav.approvals')}
                </NavLink>
                <NavLink to="/programs" className={navLinkClass}>
                  {t('nav.programs')}
                </NavLink>
                <NavLink to="/locations" className={navLinkClass}>
                  {t('nav.locations')}
                </NavLink>
                <NavLink to="/employees" className={navLinkClass}>
                  {t('nav.employees')}
                </NavLink>
                <NavLink to="/role-assignments" className={navLinkClass}>
                  {t('nav.roleAssignments')}
                </NavLink>
                <NavLink to="/audit" className={navLinkClass}>
                  {t('nav.audit')}
                </NavLink>
              </>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3 shrink-0">
            <LanguageSwitcher onDark />
            <div className="flex items-center gap-2.5 pl-3 border-l border-white/15">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-indigo-500/25 ring-1 ring-indigo-400/40 text-xs font-semibold text-indigo-200">
                {initials}
              </span>
              <div className="hidden sm:block leading-tight">
                <div className="text-sm font-medium text-white">
                  {user?.fullName}
                </div>
                {isAdmin && (
                  <div className="text-[11px] text-indigo-300 font-medium">
                    {t('common.admin')}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={logout}
              className="px-3 py-1.5 text-sm rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              {t('common.signOut')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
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
