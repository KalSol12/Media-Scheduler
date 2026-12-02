import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

export interface FieldConfig {
  key: string
  label: string
  type: 'text' | 'number' | 'checkbox' | 'select'
  required?: boolean
  options?: { value: string | number; label: string }[]
  showInTable?: boolean
}

interface ColumnConfig<T> {
  key: string
  label: string
  render?: (row: T) => ReactNode
}

interface CrudPageProps<T extends { id: number }> {
  title: string
  fields: FieldConfig[]
  columns?: ColumnConfig<T>[]
  load: () => Promise<T[]>
  create: (data: Record<string, unknown>) => Promise<unknown>
  update?: (id: number, data: Record<string, unknown>) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
}

type FormValues = Record<string, string | boolean>

const emptyForm = (fields: FieldConfig[]): FormValues =>
  Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.type === 'checkbox' ? false : f.type === 'select' ? '' : '',
    ]),
  )

export default function CrudPage<T extends { id: number }>({
  title,
  fields,
  columns,
  load,
  create,
  update,
  remove,
}: CrudPageProps<T>) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<T | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormValues>(emptyForm(fields))
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await load())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [load])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const startCreate = () => {
    setEditing(null)
    setForm(emptyForm(fields))
    setShowForm(true)
  }

  const startEdit = (row: T) => {
    setEditing(row)
    setForm(
      Object.fromEntries(
        fields.map((f) => [
          f.key,
          f.type === 'checkbox'
            ? Boolean((row as Record<string, unknown>)[f.key])
            : String((row as Record<string, unknown>)[f.key] ?? ''),
        ]),
      ),
    )
    setShowForm(true)
  }

  const buildPayload = (): Record<string, unknown> =>
    Object.fromEntries(
      fields.map((f) => {
        const v = form[f.key]
        if (f.type === 'checkbox') return [f.key, Boolean(v)]
        if (f.type === 'number') return [f.key, Number(v)]
        if (
          f.type === 'select' &&
          f.options?.every((o) => typeof o.value === 'number')
        )
          return [f.key, v === '' ? '' : Number(v)]
        return [f.key, v]
      }),
    )

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload = buildPayload()
      if (editing && update) {
        await update(editing.id, { ...editing, ...payload })
      } else {
        await create(payload)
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

  const handleDelete = async (id: number) => {
    if (!window.confirm(t('crud.confirmDelete'))) return
    try {
      await remove(id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const tableFields = fields.filter((f) => f.showInTable !== false)
  const colCount = (columns?.length ?? tableFields.length) + 1

  return (
    <div className="page-stack crud-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{title}</h1>
          <p className="page-subtitle">{t('crud.recordsCount', { count: rows.length })}</p>
        </div>
        <button onClick={startCreate} className="app-button app-button--primary">
          <span aria-hidden="true">+</span>
          {t('crud.addNew')}
        </button>
      </div>

      {error && (
        <div role="alert" className="app-alert app-alert--error">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="crud-form surface-card"
        >
          {fields.map((f) => (
            <label key={f.key} className="block text-sm">
              <span className="block text-slate-600 mb-1">
                {f.label}
                {f.required && <span className="text-red-500"> *</span>}
              </span>
              {f.type === 'checkbox' ? (
                <input
                  type="checkbox"
                  checked={Boolean(form[f.key])}
                  onChange={(e) =>
                    setForm({ ...form, [f.key]: e.target.checked })
                  }
                  className="w-4 h-4"
                />
              ) : f.type === 'select' ? (
                <select
                  required={f.required}
                  value={String(form[f.key] ?? '')}
                  onChange={(e) =>
                    setForm({ ...form, [f.key]: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow"
                >
                  <option value="">{t('schedules.selectPlaceholder')}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type === 'number' ? 'number' : 'text'}
                  required={f.required}
                  value={String(form[f.key] ?? '')}
                  onChange={(e) =>
                    setForm({ ...form, [f.key]: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow"
                />
              )}
            </label>
          ))}
          <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="app-button app-button--primary"
            >
              {saving ? t('common.saving') : editing ? t('common.update') : t('common.create')}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                setEditing(null)
              }}
              className="app-button app-button--secondary"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      <div className="surface-card table-scroll">
        <table className="data-table">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {columns ? (
              columns.map((c) => (
                <th
                  key={c.key}
                  className="text-left px-4 py-2 font-medium text-slate-600"
                >
                  {c.label}
                </th>
              ))
            ) : (
              tableFields.map((f) => (
                <th
                  key={f.key}
                  className="text-left px-4 py-2 font-medium text-slate-600"
                >
                  {f.label}
                </th>
              ))
            )}
              <th className="text-left px-4 py-2 font-medium text-slate-600">
                {t('common.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={colCount}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  {t('common.loading')}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={colCount}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true">MS</span>
                    <span>{t('crud.noRecords')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100">
                  {columns
                    ? columns.map((c) => (
                        <td key={c.key} className="px-4 py-2 text-slate-800">
                          {c.render
                            ? c.render(row)
                            : String(
                                (row as Record<string, unknown>)[c.key] ?? '',
                              )}
                        </td>
                      ))
                    : tableFields.map((f) => (
                        <td key={f.key} className="px-4 py-2 text-slate-800">
                          {f.type === 'checkbox'
                            ? row[f.key as keyof T]
                              ? t('crud.yes')
                              : t('crud.no')
                            : String(row[f.key as keyof T] ?? '')}
                        </td>
                      ))}
                  <td className="px-4 py-2">
                    <div className="flex gap-2">
                      {update && (
                        <button
                          onClick={() => startEdit(row)}
                          className="table-action"
                        >
                          {t('common.edit')}
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(row.id)}
                          className="table-action table-action--danger"
                      >
                        {t('common.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
