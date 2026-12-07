import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import {
  createProgram,
  deleteProgram,
  getPrograms,
  updateProgram,
} from '../api/client'

export default function ProgramsPage() {
  const { t } = useTranslation()
  const fields: FieldConfig[] = [
    { key: 'title', label: t('crud.title'), type: 'text', required: true, placeholder: t('crud.programTitlePlaceholder') },
    { key: 'description', label: t('crud.description'), type: 'text', placeholder: t('crud.descriptionPlaceholder') },
    { key: 'programType', label: t('crud.programType'), type: 'text', placeholder: t('crud.programTypePlaceholder') },
  ]

  return (
    <CrudPage
      title={t('nav.programs')}
      formIntro={t('crud.programFormIntro')}
      floatingForm
      iconActions
      fields={fields}
      load={getPrograms}
      create={createProgram}
      update={updateProgram}
      remove={deleteProgram}
    />
  )
}
