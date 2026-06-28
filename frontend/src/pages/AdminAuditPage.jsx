import { useEffect, useState, useCallback } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import api from '../services/api'

const ACTION_COLORS = {
  LOGIN_SUCCESS: 'bg-emerald-100 text-emerald-700',
  LOGIN_FAILED: 'bg-red-100 text-red-700',
  LOGOUT: 'bg-slate-100 text-slate-600',
  TRANSFER: 'bg-blue-100 text-blue-700',
  DEPOSIT: 'bg-emerald-100 text-emerald-700',
  WITHDRAWAL: 'bg-amber-100 text-amber-700',
  ROLE_CHANGE: 'bg-violet-100 text-violet-700',
  USER_DEACTIVATED: 'bg-red-100 text-red-700',
  USER_ACTIVATED: 'bg-emerald-100 text-emerald-700',
  ACCOUNT_FROZEN: 'bg-amber-100 text-amber-700',
  ACCOUNT_UNFROZEN: 'bg-emerald-100 text-emerald-700',
  TOKEN_REUSE: 'bg-red-100 text-red-700',
}

const AUDIT_ACTIONS = [
  'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT',
  'TRANSFER', 'DEPOSIT', 'WITHDRAWAL',
  'ROLE_CHANGE', 'USER_DEACTIVATED', 'USER_ACTIVATED',
  'ACCOUNT_FROZEN', 'ACCOUNT_UNFROZEN', 'TOKEN_REUSE',
]

function ActionBadge({ action }) {
  const color = ACTION_COLORS[action] ?? 'bg-slate-100 text-slate-600'
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${color}`}>
      {action.replace(/_/g, ' ')}
    </span>
  )
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState([])
  const [total, setTotal] = useState(0)
  const [skip, setSkip] = useState(0)
  const [actionFilter, setActionFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const LIMIT = 50

  const fetchLogs = useCallback(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const params = new URLSearchParams({ skip, limit: LIMIT })
    if (actionFilter) params.set('action', actionFilter)

    api
      .get(`/api/admin/audit-logs?${params}`, { signal: controller.signal })
      .then(({ data }) => {
        setLogs(data.logs)
        setTotal(data.total)
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setError(err.response?.data?.detail ?? 'Failed to load audit logs')
        }
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [skip, actionFilter])

  useEffect(() => {
    const cancel = fetchLogs()
    return cancel
  }, [fetchLogs])

  useEffect(() => { setSkip(0) }, [actionFilter])

  const pages = Math.ceil(total / LIMIT) || 1
  const page = Math.floor(skip / LIMIT) + 1

  return (
    <main className="p-8" aria-labelledby="audit-heading">
      <h1 id="audit-heading" className="text-2xl font-bold text-slate-900 mb-1">
        Audit Log
      </h1>
      <p className="text-slate-500 mb-6">Security-relevant events across the platform</p>

      {/* Filter */}
      <div className="mb-6">
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg bg-white px-3 py-2
                     focus:outline-none focus:ring-2 focus:ring-blue-600"
          aria-label="Filter by action"
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((a) => (
            <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="text-red-600 mb-4">{error}</p>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm" aria-label="Audit log" aria-busy={loading}>
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Action</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Actor</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Target</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">IP</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Detail</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400" aria-live="polite">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && logs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No audit events found.
                </td>
              </tr>
            )}
            {!loading && logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <ActionBadge action={log.action} />
                </td>
                <td className="px-4 py-3 text-slate-700 text-xs font-mono">
                  {log.actor_email ?? '—'}
                </td>
                <td className="px-4 py-3 text-slate-700 text-xs font-mono">
                  {log.target_user_email ?? '—'}
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs font-mono">
                  {log.ip_address ?? '—'}
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs max-w-xs truncate">
                  {log.detail ?? '—'}
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs whitespace-nowrap">
                  {formatDate(log.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {total > LIMIT && (
        <div className="flex items-center justify-between mt-4 text-sm text-slate-600">
          <span>
            Showing {skip + 1}–{Math.min(skip + LIMIT, total)} of {total}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setSkip((s) => Math.max(0, s - LIMIT))}
              disabled={page === 1}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2">Page {page} of {pages}</span>
            <button
              onClick={() => setSkip((s) => s + LIMIT)}
              disabled={page >= pages}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
