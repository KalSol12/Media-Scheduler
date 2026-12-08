import { useTranslation } from 'react-i18next'

export function TableSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return <label className="table-search"><span className="sr-only">{t('common.search')}</span><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.7" cy="8.7" r="5.7" stroke="currentColor" strokeWidth="1.6"/><path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg><input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={t('common.search')} /></label>
}

export function TablePagination({ page, pageSize, total, onPageChange }: { page: number; pageSize: number; total: number; onPageChange: (page: number) => void }) {
  const { t } = useTranslation()
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  if (total <= pageSize) return null
  return <nav className="table-pagination" aria-label={t('table.pagination')}><span>{t('table.range', { from, to, total })}</span><div><button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>{t('table.previous')}</button><span>{page} / {pages}</span><button type="button" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>{t('table.next')}</button></div></nav>
}
