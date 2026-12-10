import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import ConfirmDialog, { type ConfirmDialogAction } from '../components/ConfirmDialog'
import {
  createEmployee,
  createRoleAssignment,
  deleteEmployee,
  getEmployeeDeletionCheck,
  getEmployees,
  getRoleAssignments,
  updateEmployee,
  updateRoleAssignment,
  type EmployeeDeletionCheck,
} from '../api/client'
import { PersonnelRole, type Employee } from '../api/types'

interface EmployeeRow extends Employee {
  roles: PersonnelRole[]
  role: PersonnelRole | null
}

export default function EmployeesPage() {
  const { t } = useTranslation()
  const [roleCatalog, setRoleCatalog] = useState<PersonnelRole[]>([])
  const [deletionCheck, setDeletionCheck] =
    useState<EmployeeDeletionCheck | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean
    action: ConfirmDialogAction
    targetId: number | null
    targetName: string
  }>({ isOpen: false, action: 'delete', targetId: null, targetName: '' })

  const roleLabels: Record<number, string> = {
    [PersonnelRole.Reporter]: t('roles.reporter'),
    [PersonnelRole.Cameraman]: t('roles.cameraman'),
    [PersonnelRole.Director]: t('roles.director'),
  }
  const roleLabel = (role: PersonnelRole) =>
    roleLabels[role] ?? `${t('schedules.role')} ${role}`

  const fields: FieldConfig[] = [
    { key: 'employeeCode', label: t('auth.employeeCode'), type: 'text', required: true },
    { key: 'fullName', label: t('auth.fullName'), type: 'text', required: true },
    {
      key: 'role',
      label: t('schedules.role'),
      type: 'radio',
      options: roleCatalog.map((r) => ({ value: r, label: roleLabel(r) })),
    },
  ]

  const load = useCallback(async (): Promise<EmployeeRow[]> => {
    const [employees, assignments] = await Promise.all([
      getEmployees(),
      getRoleAssignments(),
    ])
    // Roles are stored on employee role assignments; the dropdown mirrors the
    // distinct role values that already exist in the database.
    setRoleCatalog(
      Array.from(new Set(assignments.map((a) => a.role))).sort((a, b) => a - b),
    )
    return employees.map((emp) => {
      const roles = Array.from(
        new Set(
          assignments
            .filter((a) => a.employeeId === emp.id && a.isActive)
            .map((a) => a.role),
        ),
      ).sort((a, b) => a - b)
      return { ...emp, roles, role: roles[0] ?? null }
    })
  }, [])

  const syncRole = async (employeeId: number, desired: PersonnelRole | null) => {
    const existingAll = await getRoleAssignments()
    const employeeRoles = existingAll
      .filter((a) => a.employeeId === employeeId)
      .map((a) => a.role)
    const catalog = Array.from(
      new Set([
        ...roleCatalog,
        ...employeeRoles,
        ...(desired === null ? [] : [desired]),
      ]),
    )
    for (const role of catalog) {
      const want = role === desired
      const existing = existingAll.find((a) => a.employeeId === employeeId && a.role === role)
      if (want && !existing) {
        await createRoleAssignment({ employeeId, role, isActive: true })
      } else if (want && existing && !existing.isActive) {
        await updateRoleAssignment(existing.id, { ...existing, isActive: true })
      } else if (!want && existing && existing.isActive) {
        await updateRoleAssignment(existing.id, { ...existing, isActive: false })
      }
    }
  }

  const selectedRole = (data: Record<string, unknown>): PersonnelRole | null => {
    const raw = data.role
    if (raw === '' || raw === null || raw === undefined) return null
    const value = Number(raw)
    return Number.isFinite(value) ? (value as PersonnelRole) : null
  }

  const create = async (data: Record<string, unknown>) => {
    const role = selectedRole(data)
    const created = await createEmployee({
      employeeCode: data.employeeCode,
      fullName: data.fullName,
      isActive: true,
    })
    if (role !== null) {
      await syncRole(created.id, role)
    }
  }

  const update = async (id: number, data: Record<string, unknown>) => {
    const role = selectedRole(data)
    await updateEmployee(id, {
      id,
      employeeCode: data.employeeCode,
      fullName: data.fullName,
      createdAt: data.createdAt,
      isActive: Boolean(data.isActive),
    })
    await syncRole(id, role)
  }

  const toggleActive = async (row: EmployeeRow, isActive: boolean) => {
    await updateEmployee(row.id, {
      id: row.id,
      employeeCode: row.employeeCode,
      fullName: row.fullName,
      createdAt: row.createdAt,
      isActive,
    })
  }

  const checkBeforeDelete = async (row: EmployeeRow) => {
    const check = await getEmployeeDeletionCheck(row.id)
    setDeletionCheck(check)
    if (check.hasScheduleAssignments) {
      window.alert(t('users.employeeDeleteBlocked'))
      return false
    }
    if (check.linkedAccountCount > 1) {
      window.alert(t('users.employeeLinkedToMultipleAccounts'))
      return false
    }
    setConfirmDialog({
      isOpen: true,
      action: 'delete',
      targetId: row.id,
      targetName: row.fullName || row.employeeCode,
    })
    return false
  }

  const handleConfirmDelete = async () => {
    if (!confirmDialog.targetId) return
    await deleteEmployee(confirmDialog.targetId)
    setConfirmDialog({ isOpen: false, action: 'delete', targetId: null, targetName: '' })
  }

  return (
       <>
    <CrudPage<EmployeeRow>
      title={t('nav.employees')}
      fields={fields}
      columns={[
        { key: 'employeeCode', label: t('auth.employeeCode') },
        { key: 'fullName', label: t('auth.fullName') },
        {
          key: 'roles',
          label: t('schedules.role'),
          render: (row) =>
            row.roles.length > 0 ? (
              <div className="role-pill-group">
                {row.roles.map((r) => (
                  <span
                    key={r}
                    className={`role-pill ${r === PersonnelRole.Cameraman ? 'role-pill--cameraman' : r === PersonnelRole.Director ? 'role-pill--director' : 'role-pill--reporter'}`}
                  >
                    {roleLabel(r)}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-slate-400">—</span>
            ),
        },
        {
          key: 'isActive',
          label: t('crud.active'),
          toggle: (row) => ({
            checked: row.isActive,
            onChange: (checked) => toggleActive(row, checked),
          }),
        },
      ]}
      load={load}
      create={create}
      update={update}
      remove={deleteEmployee}
      beforeDelete={checkBeforeDelete}
      deleteConfirmation={(row) => (
        <>
          <p>
            {t('users.employeeDeleteConfirm', {
              name: row.fullName,
              username:
                deletionCheck?.employeeId === row.id
                  ? deletionCheck.username ?? t('users.noLinkedLoginAccount')
                  : t('users.noLinkedLoginAccount'),
            })}
          </p>
          <p>{t('users.permanentDeleteWarning')}</p>
        </>
      )}
    />
         <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        action={confirmDialog.action}
        itemName={confirmDialog.targetName}
        onCancel={() =>
          setConfirmDialog({
            isOpen: false,
            action: 'delete',
            targetId: null,
            targetName: '',
          })
        }
        onConfirm={handleConfirmDelete}
      />
    </>
  )
}

  

