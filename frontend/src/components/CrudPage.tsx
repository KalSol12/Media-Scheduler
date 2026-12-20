import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import Modal from './Modal'
import { TablePagination, TableSearch } from './TableControls'
import DeleteConfirmationCard from './DeleteConfirmationCard'

export interface FieldConfig {
  key: string
  label: string
  type:
    | 'text'
    | 'number'
    | 'checkbox'
    | 'select'
    | 'multiselect'
    | 'radio'
  required?: boolean
  placeholder?: string
  options?: { value: string | number; label: string }[]
  showInTable?: boolean
}

interface ColumnConfig<T> {
  key: string
  label: string
  render?: (row: T) => ReactNode
  toggle?: (row: T) => {
    checked: boolean
    disabled?: boolean
    onChange: (checked: boolean) => Promise<unknown>
  }
}

interface CrudPageProps<T extends { id: number }> {
  title: string
  formIntro?: string
  floatingForm?: boolean
  iconActions?: boolean
  fields: FieldConfig[]
  columns?: ColumnConfig<T>[]
  load: () => Promise<T[]>
  create: (data: Record<string, unknown>) => Promise<unknown>
  update?: (id: number, data: Record<string, unknown>) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
  beforeDelete?: (row: T) => Promise<boolean>
  deleteConfirmation?: (row: T) => ReactNode
}

type FormValues = Record<string, string | boolean | string[]>

const emptyForm = (fields: FieldConfig[]): FormValues =>
  Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.type === 'checkbox' ? false : f.type === 'multiselect' ? [] : '',
    ]),
  )

export default function CrudPage<T extends { id: number }>({
  title,
  formIntro,
  floatingForm = false,
  iconActions = false,
  fields,
  columns,
  load,
  create,
  update,
  remove,
  beforeDelete,
  deleteConfirmation,
}: CrudPageProps<T>) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<T | null>(null)
  const [pendingDelete, setPendingDelete] = useState<T | null>(null)
  const [tableSearch, setTableSearch] = useState('')
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDescending, setSortDescending] = useState(false)
  const [tablePage, setTablePage] = useState(1)
  const tablePageSize = 10
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<FormValues>(emptyForm(fields))
  const [saving, setSaving] = useState(false)
  const [checkingDelete, setCheckingDelete] = useState(false)
  const [openField, setOpenField] = useState<string | null>(null)
  const [pendingToggles, setPendingToggles] = useState<Record<number, boolean>>({})
  const dropdownRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const refresh = useCallback(
    async (showLoading = true) => {
      if (showLoading) {
        setLoading(true)
        setError(null)
      }
      try {
        setRows(await load())
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (showLoading) setLoading(false)
      }
    },
    [load],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!openField) return
    const handlePointerDown = (event: MouseEvent) => {
      const container = dropdownRefs.current[openField]
      if (container && !container.contains(event.target as Node)) {
        setOpenField(null)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenField(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openField])

  const startCreate = () => {
    setEditing(null)
    setForm(emptyForm(fields))
    setOpenField(null)
    setShowForm(true)
  }

  const startEdit = (row: T) => {
    setEditing(row)
    setForm(
      Object.fromEntries(
        fields.map((f) => {
          const raw = (row as Record<string, unknown>)[f.key]
          if (f.type === 'checkbox') return [f.key, Boolean(raw)]
          if (f.type === 'multiselect') {
            return [f.key, Array.isArray(raw) ? raw.map(String) : []]
          }
          return [f.key, String(raw ?? '')]
        }),
      ),
    )
    setOpenField(null)
    setShowForm(true)
  }

  const buildPayload = (): Record<string, unknown> =>
    Object.fromEntries(
      fields.map((f) => {
        const v = form[f.key]
        if (f.type === 'checkbox') return [f.key, Boolean(v)]
        if (f.type === 'multiselect') {
          const list = Array.isArray(v) ? v : []
          if (f.options?.every((o) => typeof o.value === 'number')) {
            return [f.key, list.map(Number)]
          }
          return [f.key, list]
        }
        if (f.type === 'number') return [f.key, Number(v)]
        if (
          (f.type === 'select' || f.type === 'radio') &&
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
      setOpenField(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    setError(null)
    try {
      await remove(pendingDelete.id)
      setPendingDelete(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const requestDelete = async (row: T) => {
    if (checkingDelete) return
    setError(null)
    setCheckingDelete(true)
    try {
      if (beforeDelete && !(await beforeDelete(row))) return
      setPendingDelete(row)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete check failed')
    } finally {
      setCheckingDelete(false)
    }
  }

  const handleToggle = async (
    column: ColumnConfig<T>,
    row: T,
    checked: boolean,
  ) => {
    if (!column.toggle) return
    const config = column.toggle(row)
    setError(null)
    setPendingToggles((prev) => ({ ...prev, [row.id]: true }))
    setRows((prev) =>
      prev.map((item) =>
        item.id === row.id
          ? ({ ...item, [column.key]: checked } as T)
          : item,
      ),
    )
    try {
      await config.onChange(checked)
      await refresh(false)
    } catch (err) {
      await refresh(false)
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setPendingToggles((prev) => {
        const next = { ...prev }
        delete next[row.id]
        return next
      })
    }
  }

  const renderColumn = (column: ColumnConfig<T>, row: T) => {
    if (column.toggle) {
      const config = column.toggle(row)
      return (
        <input
          type="checkbox"
          className="table-toggle"
          checked={config.checked}
          disabled={config.disabled || Boolean(pendingToggles[row.id])}
          aria-label={column.label}
          onChange={(e) => void handleToggle(column, row, e.target.checked)}
        />
      )
    }
    return column.render
      ? column.render(row)
      : String((row as Record<string, unknown>)[column.key] ?? '')
  }

  const renderFormField = (f: FieldConfig) => {
    const current = Array.isArray(form[f.key]) ? (form[f.key] as string[]) : []

    if (f.type === 'multiselect') {
      const isOpen = openField === f.key
      const selectedLabels = (f.options ?? [])
        .filter((o) => current.includes(String(o.value)))
        .map((o) => o.label)
      return (
        <div key={f.key} className="block text-sm">
          <span className="block text-slate-600 mb-1">
            {f.label}
            {f.required && <span className="text-red-500"> *</span>}
          </span>
          <div
            className="crud-multiselect"
            ref={(el) => {
              dropdownRefs.current[f.key] = el
            }}
          >
            <button
              type="button"
              className={`crud-multiselect-trigger ${isOpen ? 'is-open' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={isOpen}
              onClick={() => setOpenField(isOpen ? null : f.key)}
            >
              <span
                className={`crud-multiselect-value ${selectedLabels.length === 0 ? 'is-placeholder' : ''}`}
              >
                {selectedLabels.length > 0
                  ? selectedLabels.join(', ')
                  : t('schedules.selectPlaceholder')}
              </span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M5 7.5l5 5 5-5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {isOpen && (
              <div
                className="crud-multiselect-menu"
                role="listbox"
                aria-multiselectable="true"
              >
                {f.options?.length ? (
                  f.options.map((o) => {
                    const valStr = String(o.value)
                    const checked = current.includes(valStr)
                    return (
                      <button
                        key={valStr}
                        type="button"
                        role="option"
                        aria-selected={checked}
                        className={`crud-multiselect-option ${checked ? 'is-checked' : ''}`}
                        onClick={() => {
                          const next = checked
                            ? current.filter((x) => x !== valStr)
                            : [...current, valStr]
                          setForm({ ...form, [f.key]: next })
                        }}
                      >
                        <span className="crud-multiselect-option-label">
                          {o.label}
                        </span>
                        {checked && (
                          <svg
                            className="crud-multiselect-check"
                            width="14"
                            height="14"
                            viewBox="0 0 20 20"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="m4.5 10.5 3.5 3.5 7.5-8"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                    )
                  })
                ) : (
                  <p className="crud-multiselect-empty">
                    {t('calendar.noMatches')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )
    }

    if (f.type === 'radio') {
      const value = String(form[f.key] ?? '')
      return (
        <div key={f.key} className="block text-sm">
          <span className="block text-slate-600 mb-1">
            {f.label}
            {f.required && <span className="text-red-500"> *</span>}
          </span>
          <div
            className="crud-radio-group"
            role="radiogroup"
            aria-label={f.label}
          >
            {f.options?.length ? (
              f.options.map((o) => {
                const valStr = String(o.value)
                return (
                  <label
                    key={valStr}
                    className={`crud-radio-option ${value === valStr ? 'is-checked' : ''}`}
                  >
                    <input
                      type="radio"
                      name={f.key}
                      value={valStr}
                      required={f.required}
                      checked={value === valStr}
                      onChange={() => setForm({ ...form, [f.key]: valStr })}
                    />
                    <span>{o.label}</span>
                  </label>
                )
              })
            ) : (
              <p className="crud-radio-empty">{t('roles.noneAvailable')}</p>
            )}
          </div>
        </div>
      )
    }

    return (
      <label key={f.key} className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {f.label}
          {f.required && <span className="text-red-500"> *</span>}
        </span>
        {f.type === 'checkbox' ? (
          <input
            type="checkbox"
            checked={Boolean(form[f.key])}
            onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })}
            className="w-4 h-4"
          />
        ) : f.type === 'select' ? (
          <select
            required={f.required}
            value={String(form[f.key] ?? '')}
            onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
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
            placeholder={f.placeholder}
            value={String(form[f.key] ?? '')}
            onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow"
          />
        )}
      </label>
    )
  }

  const tableFields = fields.filter((f) => f.showInTable !== false)
  const colCount = (columns?.length ?? tableFields.length) + 1

  const displayColumns = columns
    ? columns.map((c) => ({
        key: c.key,
        label: c.label,
        render: (row: T) => renderColumn(c, row),
      }))
    : tableFields.map((f) => ({
        key: f.key,
        label: f.label,
        render: (row: T) =>
          f.type === 'checkbox'
            ? row[f.key as keyof T]
              ? t('crud.yes')
              : t('crud.no')
            : String(row[f.key as keyof T] ?? ''),
      }))

  const filteredRows = useMemo(() => {
    const query = tableSearch.trim().toLocaleLowerCase()
    const filtered = rows.filter((row) => !query || Object.values(row as Record<string, unknown>).some((value) => String(value ?? '').toLocaleLowerCase().includes(query)))
    if (!sortKey) return filtered
    return [...filtered].sort((a, b) => {
      const left = String((a as Record<string, unknown>)[sortKey] ?? '')
      const right = String((b as Record<string, unknown>)[sortKey] ?? '')
      return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }) * (sortDescending ? -1 : 1)
    })
  }, [rows, tableSearch, sortKey, sortDescending])
  const pagedRows = filteredRows.slice((tablePage - 1) * tablePageSize, tablePage * tablePageSize)

  return (
    <div className="page-stack crud-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{title}</h1>
          <p className="page-subtitle">{t('crud.recordsCount', { count: rows.length })}</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="app-alert app-alert--error">
          {error}
        </div>
      )}

      {showForm && (
        floatingForm ? (
          <Modal title={editing ? `${t('common.edit')} ${title}` : `${t('crud.addNew')} ${title}`} closeLabel={t('common.close')} size="form" onClose={() => { setShowForm(false); setEditing(null); setOpenField(null) }}>
        <form
          onSubmit={handleSubmit}
          className={`crud-form surface-card ${formIntro ? 'crud-form--management-card crud-form--account-card' : ''}`}
          data-field-count={formIntro ? fields.length : undefined}
        >
          {formIntro && (
            <div className="crud-form-card-heading">
              <span className="crud-form-card-mark" aria-hidden="true">+</span>
              <div>
                <p className="page-eyebrow">{t('nav.management')}</p>
                <h2>{editing ? `${t('common.edit')} ${title}` : `${t('crud.addNew')} ${title}`}</h2>
                <p>{formIntro}</p>
              </div>
            </div>
          )}
          {fields.map(renderFormField)}
          <div className="crud-form-card-actions sm:col-span-2 lg:col-span-3 flex gap-2">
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
                setOpenField(null)
              }}
              className="app-button app-button--secondary"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
          </Modal>
        ) : (
          <form
            onSubmit={handleSubmit}
            className={`crud-form surface-card ${formIntro ? 'crud-form--management-card crud-form--account-card' : ''}`}
            data-field-count={formIntro ? fields.length : undefined}
          >
            {formIntro && <div className="crud-form-card-heading"><span className="crud-form-card-mark" aria-hidden="true">+</span><div><p className="page-eyebrow">{t('nav.management')}</p><h2>{editing ? `${t('common.edit')} ${title}` : `${t('crud.addNew')} ${title}`}</h2><p>{formIntro}</p></div></div>}
            {fields.map(renderFormField)}
            <div className="crud-form-card-actions sm:col-span-2 lg:col-span-3 flex gap-2">
              <button type="submit" disabled={saving} className="app-button app-button--primary">{saving ? t('common.saving') : editing ? t('common.update') : t('common.create')}</button>
              <button type="button" onClick={() => { setShowForm(false); setEditing(null); setOpenField(null) }} className="app-button app-button--secondary">{t('common.cancel')}</button>
            </div>
          </form>
        )
      )}

<div className="filter-toolbar crud-toolbar">
  <TableSearch value={tableSearch} onChange={(value) => { setTableSearch(value); setTablePage(1) }} />
  {!(formIntro && showForm) && (
    <button onClick={startCreate} className="app-button app-button--primary crud-toolbar-add">
      <span aria-hidden="true">+</span>
      {t('crud.addNew')}
    </button>
  )}
</div>
      <div className="mobile-card-list">
        {loading ? (
          <div className="surface-card mobile-card-empty">{t('common.loading')}</div>
        ) : filteredRows.length === 0 ? (
          <div className="surface-card mobile-card-empty">
            <div className="table-empty-state" role="status">
              <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
              <span>{t('crud.noRecords')}</span>
            </div>
          </div>
        ) : (
          pagedRows.map((row) => (
            <article key={row.id} className="surface-card mobile-data-card">
              <dl className="mobile-data-card-grid">
                {displayColumns.map((col, idx) => (
                  <div key={col.key} className={idx === 0 ? 'mobile-data-card-span' : undefined}>
                    <dt>{col.label}</dt>
                    <dd>{col.render(row)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mobile-data-card-actions">
                {update && (
                  <button
                    type="button"
                    onClick={() => startEdit(row)}
                    className={iconActions ? 'crud-icon-action' : 'app-button app-button--secondary app-button--small'}
                    aria-label={t('common.edit')}
                    title={t('common.edit')}
                  >
                    {iconActions ? (
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    ) : t('common.edit')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPendingDelete(row)}
                  className={iconActions ? 'crud-icon-action is-danger' : 'app-button app-button--danger app-button--small'}
                  aria-label={t('common.delete')}
                  title={t('common.delete')}
                >
                  {iconActions ? (
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  ) : t('common.delete')}
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="surface-card table-scroll desktop-table-wrap">
        <table className="data-table">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              {columns ? (
                columns.map((c) => (
                <th key={c.key} className="text-left px-4 py-2 font-medium text-slate-600">
                  <button type="button" className="table-sort-trigger" onClick={() => { setSortDescending((descending) => sortKey === c.key ? !descending : false); setSortKey(c.key); setTablePage(1) }}>{c.label}<span aria-hidden="true">{sortKey === c.key ? sortDescending ? ' ↓' : ' ↑' : ' ↕'}</span></button>
                </th>
              ))
            ) : (
              tableFields.map((f) => (
                <th key={f.key} className="text-left px-4 py-2 font-medium text-slate-600">
                  <button type="button" className="table-sort-trigger" onClick={() => { setSortDescending((descending) => sortKey === f.key ? !descending : false); setSortKey(f.key); setTablePage(1) }}>{f.label}<span aria-hidden="true">{sortKey === f.key ? sortDescending ? ' ↓' : ' ↑' : ' ↕'}</span></button>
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
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={colCount}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
                    <span>{t('crud.noRecords')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              pagedRows.map((row) => (
                <tr key={row.id} className="border-b border-gray-100">
                  {columns
                    ? columns.map((c) => (
                        <td key={c.key} className="px-4 py-2 text-slate-800">
                          {renderColumn(c, row)}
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
                          type="button"
                          onClick={() => startEdit(row)}
                          className={iconActions ? 'table-action table-action--icon' : 'table-action'}
                          aria-label={t('common.edit')}
                          title={t('common.edit')}
                        >
                          {iconActions ? (
                            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          ) : t('common.edit')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void requestDelete(row)}
                        disabled={checkingDelete}
                        className={iconActions ? 'table-action table-action--icon table-action--danger' : 'table-action table-action--danger'}
                        aria-label={t('common.delete')}
                        title={t('common.delete')}
                      >
                        {iconActions ? (
                          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 7h15M9 7V4.8h6V7m2.8 0-.8 13H7L6.2 7m3.3 3v6m5-6v6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        ) : t('common.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={tablePage} pageSize={tablePageSize} total={filteredRows.length} onPageChange={setTablePage} />

      {pendingDelete && (
        <Modal title={t('common.delete')} closeLabel={t('common.close')} size="details" onClose={() => setPendingDelete(null)}>
          <DeleteConfirmationCard
            title={t('common.delete')}
            description={deleteConfirmation
              ? deleteConfirmation(pendingDelete)
              : <p>{t('crud.confirmDelete')}</p>}
            cancelLabel={t('common.cancel')}
            confirmLabel={t('common.delete')}
            onCancel={() => setPendingDelete(null)}
            onConfirm={() => void handleDelete()}
          />
        </Modal>
      )}
    </div>
  )
}
