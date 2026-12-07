import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createUser,
  getEmployeeLinkIssues,
  getUnlinkedEmployees,
  getUserRoles,
  getUsers,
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
  loginRole: 'Employee',
  workRoles: [],
  isActive: true,
})

const inputCls =
  'w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow'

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
  const [form, setForm] = useState<UserForm>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [generatedPassword, setGeneratedPassword] = useState<{
    email: string
    password: string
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
    setShowForm(true)
  }

  const startEdit = (user: AppUser) => {
    setError(null)
    setViewing(null)
    setEditing(user)
    setGeneratedPassword(null)
    setForm({
      email: user.email ?? '',
      fullName: user.fullName,
      phoneNumber: user.phoneNumber ?? '',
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

  const toggleIn = <T,>(list: T[], v: T): T[] =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v]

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
      setError(t('users.employeeCodeRequired'))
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
          })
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
        <div className="app-alert app-alert--success user-password-banner">
          <div>
            <strong>{t('users.generatedPasswordTitle')}</strong>
            <div className="text-sm mt-1">
              {t('users.generatedPasswordHint', {
                email: generatedPassword.email,
              })}
            </div>
            <code className="user-password-value">
              {generatedPassword.password}
            </code>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyPassword}
              className="app-button app-button--secondary app-button--small"
            >
              {copied ? t('users.copied') : t('users.copyPassword')}
            </button>
            <button
              type="button"
              onClick={() => setGeneratedPassword(null)}
              className="app-button app-button--secondary app-button--small"
            >
              {t('common.close')}
            </button>
          </div>
        </div>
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
        <form onSubmit={handleSubmit} className="crud-form">
          {error && (
            <div role="alert" className="sm:col-span-2 lg:col-span-3 app-alert app-alert--error">
              {error}
            </div>
          )}
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('auth.fullName')} <span className="text-red-500">*</span>
            </span>
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('auth.email')} <span className="text-red-500">*</span>
            </span>
            <input
              type="email"
              required
              disabled={!!editing}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('users.phoneNumber')}
            </span>
            <input
              value={form.phoneNumber}
              onChange={(e) =>
                setForm({ ...form, phoneNumber: e.target.value })
              }
              className={inputCls}
            />
          </label>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">
              {t('users.employeeCode')}
            </span>
            <input
              value={form.employeeCode}
              required={form.loginRole === 'Employee' || form.workRoles.length > 0}
              onChange={(e) =>
                setForm({ ...form, employeeCode: e.target.value })
              }
              className={inputCls}
            />
            {(form.loginRole === 'Employee' || form.workRoles.length > 0) && (
              <span className="block text-xs text-gray-400 mt-1">
                {t('users.employeeCodeRequired')}
              </span>
            )}
          </label>
          {!editing && (
            <label className="block text-sm">
              <span className="block text-slate-600 mb-1">
                {t('users.password')}
              </span>
              <input
                type="text"
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={t('users.passwordAuto')}
                className={inputCls}
              />
              <span className="block text-xs text-gray-400 mt-1">
                {t('users.passwordHint')}
              </span>
            </label>
          )}
          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                className="w-4 h-4"
              />
              {t('crud.active')}
            </label>
          )}
          <fieldset className="block text-sm sm:col-span-2">
            <legend className="block text-slate-600 mb-1">
              {t('users.loginRole')}
            </legend>
            <div className="flex flex-wrap gap-3">
              {loginRoleOptions.map((r) => (
                <label key={r} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="radio"
                    name="loginRole"
                    required
                    checked={form.loginRole === r}
                    onChange={() => setForm({ ...form, loginRole: r })}
                    className="w-4 h-4"
                  />
                  {roleLabel(r)}
                </label>
              ))}
            </div>
            {editing && (
              <span className="block text-xs text-gray-400 mt-1">
                {editing.roles.length !== 1 ||
                !LOGIN_ROLE_KEYS.includes(editing.roles[0])
                  ? t('users.resolveExistingLoginRoles')
                  : t('users.singleLoginRoleHint')}
              </span>
            )}
          </fieldset>
          <fieldset className="block text-sm sm:col-span-2">
            <span className="block text-slate-600 mb-1">
              {t('users.workRoles')}
            </span>
            <div className="flex flex-wrap gap-3">
              {WORK_ROLES.map((r) => (
                <label key={r} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={form.workRoles.includes(r)}
                    onChange={() =>
                      setForm({
                        ...form,
                        workRoles: toggleIn(form.workRoles, r),
                      })
                    }
                    className="w-4 h-4"
                  />
                  {workRoleLabels[r]}
                </label>
              ))}
            </div>
            <span className="block text-xs text-gray-400 mt-1">
              {t('users.workRolesHint')}
            </span>
          </fieldset>
          <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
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
                {t('users.phoneNumber')}
              </th>
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('users.employeeCode')}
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
                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={8}>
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
                  <td className="px-4 py-2 text-slate-800">
                    {u.phoneNumber ?? '—'}
                  </td>
                  <td className="px-4 py-2 text-slate-800">
                    {u.employeeCode ?? '—'}
                  </td>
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
                    {(u.workRoles ?? []).length > 0 ? (
                      <div className="role-pill-group">
                        {u.workRoles.map((r) => (
                          <span
                            key={r}
                            className={`role-pill ${
                              r === PersonnelRole.Cameraman
                                ? 'role-pill--cameraman'
                                : r === PersonnelRole.Director
                                  ? 'role-pill--director'
                                  : 'role-pill--reporter'
                            }`}
                          >
                            {workRoleLabels[r] ?? `#${r}`}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`status-pill ${u.isActive ? 'status-pill--approved' : 'status-pill--rejected'}`}
                    >
                      {u.isActive ? t('crud.yes') : t('crud.no')}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => setViewing(u)}
                      className="table-action"
                    >
                      {t('users.viewDetails')}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(u)}
                      className="table-action"
                    >
                      {t('common.edit')}
                    </button>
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
          size="details"
          onClose={() => setViewing(null)}
        >
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="text-slate-500">{t('auth.fullName')}</dt>
            <dd className="text-slate-900">{viewing.fullName}</dd>

            <dt className="text-slate-500">{t('auth.email')}</dt>
            <dd className="text-slate-900">{viewing.email ?? '—'}</dd>

            <dt className="text-slate-500">{t('users.phoneNumber')}</dt>
            <dd className="text-slate-900">{viewing.phoneNumber ?? '—'}</dd>

            <dt className="text-slate-500">{t('users.employeeCode')}</dt>
            <dd className="text-slate-900">{viewing.employeeCode ?? '—'}</dd>

            <dt className="text-slate-500">{t('users.loginRole')}</dt>
            <dd className="text-slate-900">
              {viewing.roles.map(roleLabel).join(', ') || '—'}
            </dd>

            <dt className="text-slate-500">{t('users.workRoles')}</dt>
            <dd className="text-slate-900">
              {(viewing.workRoles ?? [])
                .map((role) => workRoleLabels[role])
                .filter(Boolean)
                .join(', ') || '—'}
            </dd>

            <dt className="text-slate-500">{t('crud.active')}</dt>
            <dd>
              <span
                className={`status-pill ${viewing.isActive ? 'status-pill--approved' : 'status-pill--rejected'}`}
              >
                {viewing.isActive ? t('crud.yes') : t('crud.no')}
              </span>
            </dd>
          </dl>
        </Modal>
      )}
    </div>
  )
}
