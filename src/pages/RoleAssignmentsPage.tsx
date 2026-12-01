import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import {
  createRoleAssignment,
  deleteRoleAssignment,
  getEmployees,
  getRoleAssignments,
  updateRoleAssignment,
} from '../api/client'
import { PersonnelRole, type Employee } from '../api/types'

interface RoleAssignmentRow {
  id: number
  employeeId: number
  role: PersonnelRole
  isActive: boolean
  employeeName: string
  roleLabel: string
}

export default function RoleAssignmentsPage() {
  const { t } = useTranslation()
  const [employees, setEmployees] = useState<Employee[]>([])

  useEffect(() => {
    getEmployees().then(setEmployees).catch(() => {})
  }, [])

  const roleOptions = [
    { value: PersonnelRole.Reporter, label: t('roles.reporter') },
    { value: PersonnelRole.Cameraman, label: t('roles.cameraman') },
  ]

  const fields: FieldConfig[] = [
    {
      key: 'employeeId',
      label: t('schedules.employee'),
      type: 'select',
      required: true,
      options: employees.map((e) => ({
        value: e.id,
        label: `${e.fullName} (${e.employeeCode})`,
      })),
    },
    {
      key: 'role',
      label: t('schedules.role'),
      type: 'select',
      required: true,
      options: roleOptions,
    },
    {
      key: 'isActive',
      label: t('crud.active'),
      type: 'checkbox',
    },
  ]

  return (
    <CrudPage<RoleAssignmentRow>
      title={t('nav.roleAssignments')}
      fields={fields}
      columns={[
        { key: 'employeeName', label: t('schedules.employee') },
        { key: 'roleLabel', label: t('schedules.role') },
        { key: 'isActive', label: t('crud.active') },
      ]}
      load={async () =>
        (await getRoleAssignments()).map((r) => ({
          ...r,
          employeeName:
            employees.find((e) => e.id === r.employeeId)?.fullName ??
            `#${r.employeeId}`,
          roleLabel:
            roleOptions.find((o) => o.value === r.role)?.label ??
            String(r.role),
        }))
      }
      create={createRoleAssignment}
      update={updateRoleAssignment}
      remove={deleteRoleAssignment}
    />
  )
}
