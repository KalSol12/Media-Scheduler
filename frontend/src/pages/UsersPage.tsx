import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  createUser,
  deleteUser,
  getEmployeeDeletionCheck,
  getEmployeeLinkIssues,
  getUnlinkedEmployees,
  getUserRoles,
  getUsers,
  regenerateUserPassword,
  updateUser,
  type AppUser,
  type CreateUserPayload,
  type EmployeeLinkIssue,
  type UpdateUserPayload,
} from '../api/client'
import Modal from '../components/Modal'
import { PersonnelRole, type Employee } from '../api/types'

const WORK_ROLES = [
  PersonnelRole.Reporter,
  PersonnelRole.Cameraman,
  PersonnelRole.Director,
]

const LOGIN_ROLE_KEYS = ['Employee', 'Admin', 'Manager', 'AssistantManager']

interface UserForm {
  email: string
  fullName: string
  phoneNumber: string
  employeeCode: string
  password: string
  loginRole: string
  workRoles: number[]
  isActive: boolean
}

const emptyForm = (): UserForm => ({
  email: '',
  fullName: '',
  phoneNumber: '',
  employeeCode: '',
  password: '',
  loginRole: '',
  workRoles: [],
  isActive: true,
})

const localPhoneDigits = (value: string) => {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('251')) digits = digits.slice(3)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return digits.slice(0, 9)
}

const inputCls =
  'w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow'

function UserActionsMenu({
  onView,
  onEdit,
  onDelete,
  onRemoveFromList,
  disabled,
}: {
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onRemoveFromList: () => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const placeMenu = () => {
      const trigger = triggerRef.current?.getBoundingClientRect()
      const menu = menuRef.current?.getBoundingClientRect()
      if (!trigger || !menu) return
      const gap = 5
      const top = trigger.bottom + menu.height + gap > window.innerHeight && trigger.top >= menu.height + gap
        ? trigger.top - menu.height - gap
        : Math.min(trigger.bottom + gap, window.innerHeight - menu.height - 8)
      const left = Math.max(8, Math.min(trigger.right - menu.width, window.innerWidth - menu.width - 8))
      setMenuPosition({ top, left })
    }
    placeMenu()
    const frame = window.requestAnimationFrame(placeMenu)
    const outside = (event: MouseEvent) => {
      const target = event.target as Node
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', placeMenu)
    window.addEventListener('scroll', placeMenu, true)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', placeMenu)
      window.removeEventListener('scroll', placeMenu, true)
    }
  }, [open])

  const actions = [
    { label: t('users.viewDetails'), run: onView },
    { label: t('common.edit'), run: onEdit },
    { label: t('users.removeFromListTitle'), run: onRemoveFromList },
    { label: t('common.delete'), run: onDelete, danger: true },
  ]
  return (
    <div className="user-actions-menu-wrap" ref={ref}>
      <button ref={triggerRef} type="button" className="user-actions-trigger" aria-label={t('common.actions')} title={t('common.actions')} aria-haspopup="menu" aria-expanded={open} onClick={() => { setMenuPosition(null); setOpen((value) => !value) }}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>
      </button>
      {open && createPortal(<div ref={menuRef} className="user-actions-menu" role="menu" style={menuPosition ? { top: menuPosition.top, left: menuPosition.left } : { top: -10000, left: -10000 }}>
        {actions.map((action) => <button key={action.label} type="button" role="menuitem" className={action.danger ? 'is-danger' : ''} disabled={action.danger && disabled} onClick={() => { setOpen(false); action.run() }}>{action.label}</button>)}
      </div>, document.body)}
    </div>
  )
}

function UserRoleDropdown({
  label,
  options,
  selected,
  onChange,
  placeholder,
  multiple = false,
  required = false,
}: {
  label: string
  options: { value: string; label: string }[]
  selected: string[]
  onChange: (next: string[]) => void
  placeholder: string
  multiple?: boolean
  required?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ bottom: number; left: number; width: number; maxHeight: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const selectedLabels = options.filter((option) => selected.includes(option.value)).map((option) => option.label)

  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 24)
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))
      const above = rect.top - 12
      const maxHeight = Math.min(220, Math.max(100, above))
      const bottom = Math.max(8, window.innerHeight - rect.top + 4)
      setPosition({ bottom, left, width, maxHeight })
    }
    updatePosition()
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (!wrapRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open])

  const valueLabel = selected.length === 0
    ? placeholder
    : multiple
      ? selectedLabels.join(', ')
      : selectedLabels[0]

  return (
    <div className="user-role-dropdown" ref={wrapRef}>
      <span className="user-role-dropdown-label">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        className={`user-role-dropdown-trigger ${open ? 'is-open' : ''}`}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-required={required}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={selected.length ? '' : 'is-placeholder'}>{valueLabel}</span>
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && position && createPortal(
        <div ref={menuRef} className="user-role-dropdown-menu" role="listbox" aria-label={label} aria-multiselectable={multiple} style={position}>
          {options.map((option) => {
            const isSelected = selected.includes(option.value)
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`user-role-dropdown-option ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  if (multiple) {
                    onChange(isSelected ? selected.filter((value) => value !== option.value) : [...selected, option.value])
                  } else {
                    onChange([option.value])
                    setOpen(false)
                  }
                }}
              >
                <span>{option.label}</span>
                {isSelected && <span className="user-role-dropdown-check" aria-hidden="true">✓</span>}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}

export default function UsersPage() {
  const { t } = useTranslation()
  const [users, setUsers] = useState<AppUser[]>([])
  const [unlinkedEmployees, setUnlinkedEmployees] = useState<Employee[]>([])
  const [linkIssues, setLinkIssues] = useState<EmployeeLinkIssue[]>([])
  const [loginRoles, setLoginRoles] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<AppUser | null>(null)
  const [viewing, setViewing] = useState<AppUser | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{
    user: AppUser
    username: string | null
  } | null>(null)
  const [pendingRemoval, setPendingRemoval] = useState<AppUser | null>(null)
  const [form, setForm] = useState<UserForm>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [checkingDelete, setCheckingDelete] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [generatedPassword, setGeneratedPassword] = useState<{
    email: string
    password: string
    purpose: 'created' | 'regenerated'
  } | null>(null)
  const [copied, setCopied] = useState(false)

  const workRoleLabels: Record<number, string> = {
    [PersonnelRole.Reporter]: t('roles.reporter'),
    [PersonnelRole.Cameraman]: t('roles.cameraman'),
    [PersonnelRole.Director]: t('roles.director'),
  }

  const loginRoleLabels: Record<string, string> = {
    Admin: t('common.admin'),
    Manager: t('roles.manager'),
    AssistantManager: t('roles.assistantManager'),
    Employee: t('common.teamMember'),
  }

  const roleLabel = (r: string) => loginRoleLabels[r] ?? r
  const loginRoleOptions = LOGIN_ROLE_KEYS.filter((role) =>
    loginRoles.includes(role),
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [u, r, employees, issues] = await Promise.all([
        getUsers(),
        getUserRoles(),
        getUnlinkedEmployees(),
        getEmployeeLinkIssues(),
      ])
      setUsers(u)
      setLoginRoles(r)
      setUnlinkedEmployees(employees)
      setLinkIssues(issues)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const startCreate = (employee?: Employee) => {
    setError(null)
    setViewing(null)
    setEditing(null)
    setForm({
      ...emptyForm(),
      employeeCode: employee?.employeeCode ?? '',
      fullName: employee?.fullName ?? '',
    })
    setGeneratedPassword(null)
    setShowPassword(false)
    setShowForm(true)
  }

  const startEdit = (user: AppUser) => {
    setError(null)
    setViewing(null)
    setEditing(user)
    setGeneratedPassword(null)
    setShowPassword(false)
    setForm({
      email: user.email ?? '',
      fullName: user.fullName,
      phoneNumber: user.phoneNumber ? `+251${localPhoneDigits(user.phoneNumber)}` : '',
      employeeCode: user.employeeCode ?? '',
      password: '',
      loginRole:
        user.roles.length === 1 && LOGIN_ROLE_KEYS.includes(user.roles[0])
          ? user.roles[0]
          : '',
      workRoles: user.workRoles ?? [],
      isActive: user.isActive,
    })
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setError(null)
  }

  const removeUserFromCurrentView = () => {
    if (!pendingRemoval) return
    setUsers((current) => current.filter((item) => item.id !== pendingRemoval.id))
    if (viewing?.id === pendingRemoval.id) setViewing(null)
    setPendingRemoval(null)
  }

  const handleDelete = async (user: AppUser) => {
    if (checkingDelete) return
    setError(null)
    setCheckingDelete(true)
    try {
      if (user.employeeId !== null) {
        const check = await getEmployeeDeletionCheck(user.employeeId)
        if (check.hasScheduleAssignments) {
          window.alert(t('users.deleteBlocked'))
          return
        }
        if (check.linkedAccountCount > 1) {
          window.alert(t('users.employeeLinkedToMultipleAccounts'))
          return
        }
        setPendingDelete({
          user,
          username: check.username ?? user.email,
        })
      } else {
        setPendingDelete({ user, username: user.email })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete check failed')
    } finally {
      setCheckingDelete(false)
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete || saving) return
    setSaving(true)
    setError(null)
    try {
      await deleteUser(pendingDelete.user.id)
      setPendingDelete(null)
      await refresh()
    } catch (err) {
      setPendingDelete(null)
      setError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setSaving(false)
    }
  }

  const handleRegeneratePassword = async () => {
    if (!editing) return
    if (
      !window.confirm(
        t('users.regeneratePasswordConfirm', {
          email: editing.email ?? editing.fullName,
        }),
      )
    ) {
      return
    }

    setSaving(true)
    setError(null)
    try {
      const result = await regenerateUserPassword(editing.id)
      setGeneratedPassword({
        email: editing.email ?? editing.fullName,
        password: result.generatedPassword,
        purpose: 'regenerated',
      })
      setCopied(false)
      setShowForm(false)
      setEditing(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed')
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.loginRole) {
      setError(t('users.loginRoleRequired'))
      return
    }
    if (
      (form.loginRole === 'Employee' || form.workRoles.length > 0) &&
      !form.employeeCode.trim()
    ) {
      setError(t('users.employeeCodeValidation'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (editing) {
        const payload: UpdateUserPayload = {
          fullName: form.fullName,
          phoneNumber: form.phoneNumber || undefined,
          employeeCode: form.employeeCode,
          roles: [form.loginRole],
          workRoles: form.workRoles,
          isActive: form.isActive,
        }
        await updateUser(editing.id, payload)
      } else {
        const payload: CreateUserPayload = {
          email: form.email,
          fullName: form.fullName,
          phoneNumber: form.phoneNumber || undefined,
          employeeCode: form.employeeCode || undefined,
          roles: [form.loginRole],
          workRoles: form.workRoles,
          password: form.password || undefined,
        }
        const res = await createUser(payload)
        if (res.generatedPassword) {
          setGeneratedPassword({
            email: res.user.email ?? form.email,
            password: res.generatedPassword,
            purpose: 'created',
          })
          setCopied(false)
        }
      }
      setShowForm(false)
      setEditing(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const copyPassword = async () => {
    if (!generatedPassword) return
    try {
      await navigator.clipboard.writeText(generatedPassword.password)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard unavailable — user can select the text manually
    }
  }

  return (
    <div className="page-stack crud-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{t('nav.users')}</h1>
          <p className="page-subtitle">
            {t('crud.recordsCount', { count: users.length })}
          </p>
        </div>
        <button onClick={() => startCreate()} className="app-button app-button--primary">
          <span aria-hidden="true">+</span>
          {t('crud.addNew')}
        </button>
      </div>

      {generatedPassword && (
        <Modal
          title={t(
            generatedPassword.purpose === 'regenerated'
              ? 'users.regeneratedPasswordTitle'
              : 'users.generatedPasswordTitle',
          )}
          closeLabel={t('common.close')}
          size="details"
          onClose={() => setGeneratedPassword(null)}
        >
          <div className="user-details-card user-password-modal-card">
            <div className="user-details-hero">
              <span className="user-details-avatar user-password-avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><path d="M7 10V7a5 5 0 0 1 10 0v3m-12 0h14v11H5V10Zm7 4v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              <div className="user-details-identity">
                <h3>{generatedPassword.email}</h3>
                <p>
                  {t(
                    generatedPassword.purpose === 'regenerated'
                      ? 'users.regeneratedPasswordHint'
                      : 'users.generatedPasswordHint',
                    { email: generatedPassword.email },
                  )}
                </p>
              </div>
            </div>
            <section className="user-details-section user-password-content">
              <span className="user-password-label">{t('users.password')}</span>
              <div className="user-password-copy-row">
                <code className="user-password-value">{generatedPassword.password}</code>
                <button type="button" onClick={copyPassword} className="app-button app-button--primary user-password-copy-button">
                  {copied ? t('users.copied') : t('users.copyPassword')}
                </button>
              </div>
            </section>
          </div>
        </Modal>
      )}

      {error && !showForm && (
        <div role="alert" className="app-alert app-alert--error">
          {error}
        </div>
      )}

      {linkIssues.length > 0 && (
        <section className="app-alert app-alert--error" role="alert">
          <strong>{t('users.duplicateLinkWarning')}</strong>
          <ul className="mt-2 list-disc pl-5">
            {linkIssues.map((issue) => (
              <li key={issue.employeeId}>
                {t('users.employeeLinkIssue', {
                  employeeId: issue.employeeId,
                  emails: issue.emails.filter(Boolean).join(', '),
                })}
              </li>
            ))}
          </ul>
        </section>
      )}

      {unlinkedEmployees.length > 0 && (
        <section className="surface-card p-4" aria-labelledby="unlinked-employees-heading">
          <div className="mb-3">
            <h2 id="unlinked-employees-heading" className="text-base font-semibold text-slate-800">
              {t('users.unlinkedEmployees')}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {t('users.unlinkedEmployeesHint')}
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {unlinkedEmployees.map((employee) => (
              <div
                key={employee.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <div className="font-medium text-slate-800">{employee.fullName}</div>
                  <div className="text-sm text-slate-500">
                    {employee.employeeCode}
                    {!employee.isActive && ` · ${t('users.inactive')}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startCreate(employee)}
                  className="app-button app-button--secondary app-button--small"
                >
                  {t('users.createAccount')}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {showForm && (
        <Modal
          title={editing ? t('users.editAccountTitle') : t('users.createAccountTitle')}
          closeLabel={t('common.close')}
          size="form"
          onClose={closeForm}
        >
        <form onSubmit={handleSubmit} className="crud-form user-account-form">
          {error && (
            <div role="alert" className="user-account-error app-alert app-alert--error">
              {error}
            </div>
          )}
          <section className="user-account-profile-section">
            <div className="user-account-section-heading">
              <h3>{t('users.profileInformation')}</h3>
              <p>{t('users.profileInformationHint')}</p>
            </div>
            <div className="user-account-profile-grid">
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('auth.fullName')} <span className="text-red-500">*</span>
            </span>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className={inputCls}
              placeholder={t('users.fullNamePlaceholder')}
            />
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('auth.email')} <span className="text-red-500">*</span>
            </span>
            <div className={`user-account-email-wrap ${editing ? 'is-readonly' : ''}`}>
              <input
                type="email"
                required
                readOnly={!!editing}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
                placeholder={t('users.emailPlaceholder')}
              />
              {editing && <svg className="user-account-lock-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.7" /><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>}
            </div>
            {editing && <span className="user-account-field-hint">{t('users.emailCannotChange')}</span>}
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('users.phoneNumber')}
            </span>
            <div className="user-account-phone-wrap">
              <span className="user-account-phone-prefix" aria-hidden="true">+251</span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={9}
                pattern="[0-9]{9}"
                value={localPhoneDigits(form.phoneNumber)}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 9)
                  setForm({ ...form, phoneNumber: digits ? `+251${digits}` : '' })
                }}
                className={inputCls}
                aria-label={`${t('users.phoneNumber')} +251`}
                placeholder={t('users.phonePlaceholder')}
              />
            </div>
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('users.employeeCode')}
              {(form.loginRole === 'Employee' || form.workRoles.length > 0) && <span className="text-red-500"> *</span>}
            </span>
            <input
              value={form.employeeCode}
              required={form.loginRole === 'Employee' || form.workRoles.length > 0}
              onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
              className={inputCls}
              placeholder={t('users.employeeCodePlaceholder')}
            />
          </label>
          {!editing && (
            <label className="block text-sm user-account-password-field">
              <span className="block text-slate-600 mb-1">
                {t('users.password')}
              </span>
              <div className="user-account-password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={t('users.passwordAuto')}
                  className={inputCls}
                />
                <button
                  type="button"
                  className="user-account-password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={t(showPassword ? 'common.hidePassword' : 'common.showPassword')}
                  title={t(showPassword ? 'common.hidePassword' : 'common.showPassword')}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.8 4.3 10 7-.4.9-1.3 2.2-2.6 3.4M6.2 6.2C3.9 7.7 2.5 10 2 12c1.2 2.7 4.8 7 10 7 1.2 0 2.3-.2 3.3-.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" /></svg>
                  )}
                </button>
              </div>
            </label>
          )}
            </div>
          </section>
          <section className="user-account-access-section">
            <div className="user-account-section-heading">
              <h3>{t('users.accessAndRoles')}</h3>
            </div>
            {editing && (
              <label className={`user-account-active-field ${form.isActive ? 'is-active' : 'is-inactive'}`}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  aria-label={t('crud.active')}
                />
              <span className="user-account-active-copy"><strong>{t('crud.active')}</strong></span>
              <span className="user-account-switch" aria-hidden="true">
                <svg viewBox="0 0 20 20" fill="none"><path d="m4.5 10.3 3.3 3.3 7.7-7.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              </label>
            )}
          <div className="user-account-roles-row">
            <section className="user-account-role-panel">
              <div className="user-account-role-heading">
                <strong>{t('users.loginRole')} <span className="text-red-500">*</span></strong>
              </div>
              <UserRoleDropdown
                label={t('users.loginRole')}
                options={loginRoleOptions.map((role) => ({ value: role, label: roleLabel(role) }))}
                selected={form.loginRole ? [form.loginRole] : []}
                onChange={(selected) => setForm({ ...form, loginRole: selected[0] ?? '' })}
                placeholder={t('users.loginRolePlaceholder')}
                required
              />
              {editing && (
                <span className="user-account-field-hint">
                  {editing.roles.length !== 1 || !LOGIN_ROLE_KEYS.includes(editing.roles[0])
                    ? t('users.resolveExistingLoginRoles')
                    : t('users.singleLoginRoleHint')}
                </span>
              )}
            </section>
            <section className="user-account-role-panel">
              <div className="user-account-role-heading">
                <strong>{t('users.workRoles')}</strong>
              </div>
              <UserRoleDropdown
                label={t('users.workRoles')}
                options={WORK_ROLES.map((role) => ({ value: String(role), label: workRoleLabels[role] }))}
                selected={form.workRoles.map(String)}
                onChange={(selected) => setForm({ ...form, workRoles: selected.map(Number) })}
                placeholder={t('schedules.selectPlaceholder')}
                multiple
              />
            </section>
          </div>
          </section>
          <div className="user-account-actions sm:col-span-2 lg:col-span-3">
            {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleRegeneratePassword()}
                className="app-button app-button--secondary"
              >
                {saving
                  ? t('users.regeneratingPassword')
                  : t('users.regeneratePassword')}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="app-button app-button--primary"
            >
              {saving
                ? t('common.saving')
                : editing
                  ? t('common.update')
                  : t('common.create')}
            </button>
            <button
              type="button"
              onClick={closeForm}
              className="app-button app-button--secondary"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
        </Modal>
      )}

      <div className="surface-card table-scroll desktop-table-wrap">
        <table className="data-table">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('auth.fullName')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('auth.email')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('users.loginRole')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('users.workRoles')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('crud.active')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('common.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
                    <span>{t('crud.noRecords')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-b border-gray-100">
                  <td className="px-4 py-2 text-slate-800">{u.fullName}</td>
                  <td className="px-4 py-2 text-slate-800">{u.email}</td>
                  <td className="px-4 py-2">
                    <div className="role-pill-group">
                      {u.roles.map((r) => (
                        <span key={r} className="role-pill role-pill--login">
                          {roleLabel(r)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="user-work-role-summary" title={(u.workRoles ?? []).map((role) => workRoleLabels[role] ?? `#${role}`).join(', ')}>
                      {(u.workRoles ?? []).length ? <>
                        <span className={`role-pill ${u.workRoles![0] === PersonnelRole.Cameraman ? 'role-pill--cameraman' : u.workRoles![0] === PersonnelRole.Director ? 'role-pill--director' : 'role-pill--reporter'}`}>{workRoleLabels[u.workRoles![0]] ?? `#${u.workRoles![0]}`}</span>
                        {(u.workRoles ?? []).length > 1 && <span className="user-work-role-count" aria-label={`${(u.workRoles ?? []).length - 1} more roles`}>+{(u.workRoles ?? []).length - 1}</span>}
                      </> : <span className="text-slate-400">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`status-pill ${u.isActive ? 'status-pill--approved' : 'status-pill--rejected'}`}
                    >
                      {t(u.isActive ? 'users.accountActiveShort' : 'users.accountInactiveShort')}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <div className="user-table-actions">
                      <UserActionsMenu
                        onView={() => setViewing(u)}
                        onEdit={() => startEdit(u)}
                        onDelete={() => void handleDelete(u)}
                        onRemoveFromList={() => setPendingRemoval(u)}
                        disabled={saving || checkingDelete}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {viewing && (
        <Modal
          title={t('users.userDetailsTitle')}
          closeLabel={t('common.close')}
          size="form"
          onClose={() => setViewing(null)}
        >
          <div className="user-details-card">
            <div className="user-details-hero">
              <span className="user-details-avatar" aria-hidden="true">{viewing.fullName.slice(0, 1).toUpperCase()}</span>
              <div className="user-details-identity">
                <h3>{viewing.fullName}</h3>
                <p>{viewing.email ?? '—'}</p>
              </div>
              <span className={`user-account-status-badge ${viewing.isActive ? 'is-active' : 'is-inactive'}`}>
                {t(viewing.isActive ? 'users.accountActiveShort' : 'users.accountInactiveShort')}
              </span>
            </div>

            <section className="user-details-section">
              <div className="user-account-section-heading">
                <h3>{t('users.profileInformation')}</h3>
                <p>{t('users.profileInformationHint')}</p>
              </div>
              <dl className="user-details-grid">
                <div><dt>{t('auth.fullName')}</dt><dd>{viewing.fullName}</dd></div>
                <div><dt>{t('auth.email')}</dt><dd>{viewing.email ?? '—'}</dd></div>
                <div><dt>{t('users.phoneNumber')}</dt><dd>{viewing.phoneNumber ?? '—'}</dd></div>
                <div><dt>{t('users.employeeCode')}</dt><dd>{viewing.employeeCode ?? '—'}</dd></div>
              </dl>
            </section>

            <section className="user-details-section user-details-access">
              <h3>{t('users.accessAndRoles')}</h3>
              <div className="user-details-role-grid">
                <div>
                  <h4>{t('users.loginRole')}</h4>
                  <div className="role-pill-group">
                    {viewing.roles.length ? viewing.roles.map((role) => <span key={role} className="role-pill role-pill--login">{roleLabel(role)}</span>) : '—'}
                  </div>
                </div>
                <div>
                  <h4>{t('users.workRoles')}</h4>
                  <div className="role-pill-group">
                    {(viewing.workRoles ?? []).length ? (viewing.workRoles ?? []).map((role) => <span key={role} className={`role-pill ${role === PersonnelRole.Cameraman ? 'role-pill--cameraman' : role === PersonnelRole.Director ? 'role-pill--director' : 'role-pill--reporter'}`}>{workRoleLabels[role] ?? `#${role}`}</span>) : '—'}
                  </div>
                </div>
              </div>
            </section>

          </div>
        </Modal>
      )}

      {pendingDelete && (
        <Modal
          title={t('common.delete')}
          closeLabel={t('common.close')}
          size="details"
          onClose={() => {
            if (!saving) setPendingDelete(null)
          }}
        >
          <div className="user-details-card user-removal-card">
            <div className="user-removal-illustration" aria-hidden="true">
              <span>
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
            <section className="user-removal-copy" aria-live="polite">
              <h3>{t('common.delete')}</h3>
              <p>
                {pendingDelete.user.employeeId !== null
                  ? t('users.employeeDeleteConfirm', {
                      name: pendingDelete.user.fullName,
                      username:
                        pendingDelete.username ??
                        t('users.noLinkedLoginAccount'),
                    })
                  : t('users.deleteAccountConfirm', {
                      name: pendingDelete.user.fullName,
                      username:
                        pendingDelete.username ??
                        t('users.noLinkedLoginAccount'),
                    })}
              </p>
              <p>{t('users.permanentDeleteWarning')}</p>
            </section>
            <div className="user-removal-actions">
              <button
                type="button"
                className="app-button app-button--secondary"
                disabled={saving}
                onClick={() => setPendingDelete(null)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="app-button app-button--danger user-removal-confirm"
                disabled={saving}
                onClick={() => void confirmDelete()}
              >
                {saving ? t('common.saving') : t('common.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {pendingRemoval && (
        <Modal
          title={t('users.removeFromListTitle')}
          closeLabel={t('common.close')}
          size="details"
          onClose={() => setPendingRemoval(null)}
        >
          <div className="user-details-card user-removal-card">
            <div className="user-removal-illustration" aria-hidden="true">
              <span>
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </div>
            <section className="user-removal-copy" aria-live="polite">
              <h3>{t('users.removeFromListTitle')}</h3>
              <p>{t('users.removeFromListConfirm', { name: pendingRemoval.fullName })}</p>
            </section>
            <div className="user-removal-actions">
              <button type="button" className="app-button app-button--secondary" onClick={() => setPendingRemoval(null)}>
                {t('common.cancel')}
              </button>
              <button type="button" className="app-button app-button--danger user-removal-confirm" onClick={removeUserFromCurrentView}>
                {t('common.delete')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
