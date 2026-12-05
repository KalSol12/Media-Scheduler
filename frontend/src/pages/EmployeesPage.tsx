import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import {
  createEmployee,
  createRoleAssignment,
  deleteEmployee,
  getEmployees,
  getRoleAssignments,
  updateEmployee,
  updateRoleAssignment,
} from '../api/client'
import { PersonnelRole, type Employee } from '../api/types'

interface EmployeeRow extends Employee {
  roles: PersonnelRole[]
}

const ALL_ROLES: PersonnelRole[] = [
  PersonnelRole.Reporter,
  PersonnelRole.Cameraman,
  PersonnelRole.Director,
]

export default function EmployeesPage() {
  const { t } = useTranslation()

  const roleLabels: Record<PersonnelRole, string> = {
    [PersonnelRole.Reporter]: t('roles.reporter'),
    [PersonnelRole.Cameraman]: t('roles.cameraman'),
    [PersonnelRole.Director]: t('roles.director'),
  }

  const fields: FieldConfig[] = [
    { key: 'employeeCode', label: t('auth.employeeCode'), type: 'text', required: true },
    { key: 'fullName', label: t('auth.fullName'), type: 'text', required: true },
    {
      key: 'roles',
      label: t('schedules.role'),
      type: 'multiselect',
      options: ALL_ROLES.map((r) => ({ value: r, label: roleLabels[r] })),
    },
  ]

  const load = useCallback(async (): Promise<EmployeeRow[]> => {
    const [employees, assignments] = await Promise.all([
      getEmployees(),
      getRoleAssignments(),
    ])
    return employees.map((emp) => ({
      ...emp,
      roles: ALL_ROLES.filter((role) =>
        assignments.some((a) => a.employeeId === emp.id && a.role === role && a.isActive),
      ),
    }))
  }, [])

  const syncRoles = async (employeeId: number, desired: PersonnelRole[]) => {
    const existingAll = await getRoleAssignments()
    for (const role of ALL_ROLES) {
      const want = desired.includes(role)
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

  const create = async (data: Record<string, unknown>) => {
    const selectedRoles = Array.isArray(data.roles)
      ? (data.roles as PersonnelRole[])
      : []
    const created = await createEmployee({
      employeeCode: data.employeeCode,
      fullName: data.fullName,
      isActive: true,
    })
    if (selectedRoles.length > 0) {
      await syncRoles(created.id, selectedRoles)
    }
  }

  const update = async (id: number, data: Record<string, unknown>) => {
    const selectedRoles = Array.isArray(data.roles)
      ? (data.roles as PersonnelRole[])
      : []
    await updateEmployee(id, {
      id,
      employeeCode: data.employeeCode,
      fullName: data.fullName,
      createdAt: data.createdAt,
      isActive: Boolean(data.isActive),
    })
    await syncRoles(id, selectedRoles)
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

  return (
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
                    {roleLabels[r]}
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
    />
  )
}
