import { useTranslation } from 'react-i18next'
import CrudPage, { type FieldConfig } from '../components/CrudPage'
import {
  createLocation,
  deleteLocation,
  getLocations,
  updateLocation,
} from '../api/client'

export default function LocationsPage() {
  const { t } = useTranslation()
  const fields: FieldConfig[] = [
    { key: 'locationName', label: t('crud.locationName'), type: 'text', required: true },
    { key: 'description', label: t('crud.description'), type: 'text' },
  ]

  return (
    <CrudPage
      title={t('nav.locations')}
      formIntro={t('crud.locationFormIntro')}
      iconActions
      fields={fields}
      load={getLocations}
      create={createLocation}
      update={updateLocation}
      remove={deleteLocation}
    />
  )
}
