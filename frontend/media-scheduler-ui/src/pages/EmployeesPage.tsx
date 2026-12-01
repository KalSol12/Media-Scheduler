import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import {
  createEmployee,
  deleteEmployee,
  getEmployees,
  updateEmployee,
} from '../api/client'

export default function EmployeesPage() {
  const { t } = useTranslation()
  const fields: FieldConfig[] = [
    { key: 'employeeCode', label: t('auth.employeeCode'), type: 'text', required: true },
    { key: 'fullName', label: t('auth.fullName'), type: 'text', required: true },
    { key: 'isActive', label: t('crud.active'), type: 'checkbox' },
  ]

  return (
    <CrudPage
      title={t('nav.employees')}
      fields={fields}
      load={getEmployees}
      create={createEmployee}
      update={updateEmployee}
      remove={deleteEmployee}
    />
  )
}
