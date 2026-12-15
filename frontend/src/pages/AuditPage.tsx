import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getAuditLogs, type AuditLog } from '../api/client'
import { AuditFilterIcon, FilterDropdown } from '../components/schedulePickers'
import { TablePagination, TableSearch } from '../components/TableControls'

export default function AuditPage() {
  const { t } = useTranslation()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [entityType, setEntityType] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState('performedAt')
  const [sortDesc, setSortDesc] = useState(true)
  const pageSize = 10
  const filteredLogs = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const sortValue = (log: AuditLog) =>
      sortKey === 'performedAt'
        ? new Date(log.performedAt).getTime()
        : sortKey === 'entity'
          ? `${log.entityType} #${log.entityId}`.toLocaleLowerCase()
          : String((log as unknown as Record<string, unknown>)[sortKey] ?? '').toLocaleLowerCase()
    return logs.filter((log) => !query || [log.action, log.entityType, log.entityId, log.performedBy, log.details].join(' ').toLocaleLowerCase().includes(query)).sort((a, b) => {
      const va = sortValue(a)
      const vb = sortValue(b)
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * (sortDesc ? -1 : 1)
      return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * (sortDesc ? -1 : 1)
    })
  }, [logs, search, sortKey, sortDesc])
  const pageLogs = filteredLogs.slice((page - 1) * pageSize, page * pageSize)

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
      </div>

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

<div className="filter-toolbar audit-toolbar">
  <TableSearch value={search} onChange={(value) => { setSearch(value); setPage(1) }} />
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

      <div className="mobile-card-list">
        {loading ? (
          <div className="surface-card mobile-card-empty">{t('common.loading')}</div>
        ) : filteredLogs.length === 0 ? (
          <div className="surface-card mobile-card-empty">
            <div className="table-empty-state" role="status">
              <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
              <span>{t('audit.noEntries')}</span>
            </div>
          </div>
        ) : (
          pageLogs.map((l) => (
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
          <thead>
            <tr>
              <th><button type="button" className="table-sort-trigger" onClick={() => { setSortDesc((v) => sortKey === 'performedAt' ? !v : false); setSortKey('performedAt') }}>{t('audit.time')} {sortKey === 'performedAt' ? (sortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th><button type="button" className="table-sort-trigger" onClick={() => { setSortDesc((v) => sortKey === 'entity' ? !v : false); setSortKey('entity') }}>{t('audit.entity')} {sortKey === 'entity' ? (sortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th><button type="button" className="table-sort-trigger" onClick={() => { setSortDesc((v) => sortKey === 'action' ? !v : false); setSortKey('action') }}>{t('audit.action')} {sortKey === 'action' ? (sortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th><button type="button" className="table-sort-trigger" onClick={() => { setSortDesc((v) => sortKey === 'performedBy' ? !v : false); setSortKey('performedBy') }}>{t('audit.performedBy')} {sortKey === 'performedBy' ? (sortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th>{t('audit.details')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="audit-empty-cell">
                  {t('common.loading')}
                </td>
              </tr>
            ) : filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
                    <span>{t('audit.noEntries')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              pageLogs.map((l) => (
                <tr key={l.id}>
                  <td className="audit-time-cell">
                    {new Date(l.performedAt).toLocaleString()}
                  </td>
                  <td className="audit-entity-cell">
                    {l.entityType} #{l.entityId}
                  </td>
                  <td>{l.action}</td>
                  <td>{l.performedBy}</td>
                  <td>{l.details ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={page} pageSize={pageSize} total={filteredLogs.length} onPageChange={setPage} />
    </div>
  )
}
