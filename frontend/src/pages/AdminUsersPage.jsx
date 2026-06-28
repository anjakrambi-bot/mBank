import { useEffect, useState, useCallback } from 'react'
import { Search, ChevronLeft, ChevronRight } from 'lucide-react'
import api from '../services/api'
import { useDebounce } from '../hooks/useDebounce'

const ROLE_COLORS = {
  ADMIN: 'bg-violet-100 text-violet-700',
  CUSTOMER: 'bg-blue-100 text-blue-700',
}

function Badge({ text, colorClass }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${colorClass}`}>
      {text}
    </span>
  )
}

function StatusDot({ active }) {
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-300'}`}
      aria-label={active ? 'Active' : 'Inactive'}
    />
  )
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState([])
  const [total, setTotal] = useState(0)
  const [skip, setSkip] = useState(0)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState(null)

  const debouncedSearch = useDebounce(search, 300)
  const LIMIT = 20

  const fetchUsers = useCallback(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    const params = new URLSearchParams({ skip, limit: LIMIT })
    if (debouncedSearch) params.set('search', debouncedSearch)
    if (roleFilter) params.set('role', roleFilter)

    api
      .get(`/api/admin/users?${params}`, { signal: controller.signal })
      .then(({ data }) => {
        setUsers(data.users)
        setTotal(data.total)
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setError(err.response?.data?.detail ?? 'Failed to load users')
        }
      })
      .finally(() => setLoading(false))

    return () => controller.abort()
  }, [skip, debouncedSearch, roleFilter])

  useEffect(() => {
    const cancel = fetchUsers()
    return cancel
  }, [fetchUsers])

  // reset page when filters change
  useEffect(() => { setSkip(0) }, [debouncedSearch, roleFilter])

  const toggleActive = async (user) => {
    setActionLoading(user.id)
    try {
      await api.patch(`/api/admin/users/${user.id}/active`, { is_active: !user.is_active })
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_active: !u.is_active } : u))
      )
    } catch (err) {
      alert(err.response?.data?.detail ?? 'Action failed')
    } finally {
      setActionLoading(null)
    }
  }

  const changeRole = async (user, newRole) => {
    setActionLoading(user.id)
    try {
      await api.patch(`/api/admin/users/${user.id}/role`, { role: newRole })
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: newRole } : u))
      )
    } catch (err) {
      alert(err.response?.data?.detail ?? 'Action failed')
    } finally {
      setActionLoading(null)
    }
  }

  const pages = Math.ceil(total / LIMIT) || 1
  const page = Math.floor(skip / LIMIT) + 1

  return (
    <main className="p-8" aria-labelledby="users-heading">
      <h1 id="users-heading" className="text-2xl font-bold text-slate-900 mb-1">
        Users
      </h1>
      <p className="text-slate-500 mb-6">Manage platform users</p>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white
                       focus:outline-none focus:ring-2 focus:ring-blue-600 w-56"
            aria-label="Search users"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg bg-white px-3 py-2
                     focus:outline-none focus:ring-2 focus:ring-blue-600"
          aria-label="Filter by role"
        >
          <option value="">All roles</option>
          <option value="CUSTOMER">Customer</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>

      {error && (
        <p role="alert" className="text-red-600 mb-4">{error}</p>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm" aria-label="Users table" aria-busy={loading}>
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-slate-600">User</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Role</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Status</th>
              <th className="text-left px-4 py-3 font-medium text-slate-600">Joined</th>
              <th className="text-right px-4 py-3 font-medium text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400" aria-live="polite">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  No users found.
                </td>
              </tr>
            )}
            {!loading && users.map((user) => (
              <tr key={user.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{user.full_name}</p>
                  <p className="text-xs text-slate-400">{user.email}</p>
                </td>
                <td className="px-4 py-3">
                  <Badge text={user.role} colorClass={ROLE_COLORS[user.role] ?? 'bg-slate-100 text-slate-600'} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <StatusDot active={user.is_active} />
                    <span className="text-slate-600">{user.is_active ? 'Active' : 'Inactive'}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(user.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => toggleActive(user)}
                      disabled={actionLoading === user.id}
                      className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100
                                 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      aria-label={user.is_active ? `Deactivate ${user.full_name}` : `Activate ${user.full_name}`}
                    >
                      {user.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                    <select
                      value={user.role}
                      onChange={(e) => changeRole(user, e.target.value)}
                      disabled={actionLoading === user.id}
                      className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white
                                 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      aria-label={`Change role for ${user.full_name}`}
                    >
                      <option value="CUSTOMER">Customer</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>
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
