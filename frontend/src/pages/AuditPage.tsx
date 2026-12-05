import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getAuditLogs, type AuditLog } from '../api/client'
import { AuditFilterIcon, FilterDropdown } from '../components/schedulePickers'

export default function AuditPage() {
  const { t } = useTranslation()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [entityType, setEntityType] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setLogs(await getAuditLogs(entityType || undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [entityType])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <div className="page-stack audit-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{t('pages.audit')}</h1>
        </div>
        <div className="audit-filter">
          <FilterDropdown
            label={t('audit.entity')}
            icon={<AuditFilterIcon />}
            value={entityType}
            options={[
              { value: 'Schedule', label: t('audit.schedule') },
              { value: 'Employee', label: t('audit.employee') },
            ]}
            allLabel={t('audit.allEntities')}
            onChange={setEntityType}
          />
        </div>
      </div>

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

      <div className="mobile-card-list">
        {loading ? (
          <div className="surface-card mobile-card-empty">{t('common.loading')}</div>
        ) : logs.length === 0 ? (
          <div className="surface-card mobile-card-empty">
            <div className="table-empty-state" role="status">
              <span className="table-empty-mark" aria-hidden="true">MS</span>
              <span>{t('audit.noEntries')}</span>
            </div>
          </div>
        ) : (
          logs.map((l) => (
            <article key={l.id} className="surface-card mobile-data-card">
              <div className="mobile-data-card-head">
                <div className="mobile-data-card-title">
                  <h3>{l.action}</h3>
                  <p>{l.entityType} #{l.entityId}</p>
                </div>
                <span className="mobile-data-card-time">
                  {new Date(l.performedAt).toLocaleString()}
                </span>
              </div>
              <dl className="mobile-data-card-grid">
                <div>
                  <dt>{t('audit.performedBy')}</dt>
                  <dd>{l.performedBy}</dd>
                </div>
                <div className="mobile-data-card-span">
                  <dt>{t('audit.details')}</dt>
                  <dd>{l.details ?? '—'}</dd>
                </div>
              </dl>
            </article>
          ))
        )}
      </div>

      <div className="surface-card table-scroll desktop-table-wrap">
        <table className="data-table">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('audit.time')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('audit.entity')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('audit.action')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('audit.performedBy')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('audit.details')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true">MS</span>
                    <span>{t('audit.noEntries')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    {new Date(l.performedAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {l.entityType} #{l.entityId}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{l.action}</td>
                  <td className="px-3 py-2 text-slate-800">{l.performedBy}</td>
                  <td className="px-3 py-2 text-slate-800">{l.details ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
