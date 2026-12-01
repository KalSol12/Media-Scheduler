import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getAuditLogs, type AuditLog } from '../api/client'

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
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold text-slate-900">{t('pages.audit')}</h1>
        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
        >
          <option value="">{t('audit.allEntities')}</option>
          <option value="Schedule">Schedule</option>
          <option value="Employee">Employee</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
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
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  {t('audit.noEntries')}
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
