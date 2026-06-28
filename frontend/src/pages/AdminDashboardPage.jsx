import { useEffect, useState } from 'react'
import { Users, Layers, ShieldAlert, Activity } from 'lucide-react'
import api from '../services/api'

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 flex items-center gap-4">
      <span className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <Icon size={22} aria-hidden="true" />
      </span>
      <div>
        <p className="text-2xl font-bold text-slate-900">{value ?? '—'}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  )
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    api
      .get('/api/admin/stats', { signal: controller.signal })
      .then(({ data }) => setStats(data))
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setError(err.response?.data?.detail ?? 'Failed to load stats')
        }
      })
    return () => controller.abort()
  }, [])

  return (
    <main className="p-8" aria-labelledby="admin-dash-heading">
      <h1 id="admin-dash-heading" className="text-2xl font-bold text-slate-900 mb-1">
        Dashboard
      </h1>
      <p className="text-slate-500 mb-8">Platform overview</p>

      {error && (
        <p role="alert" className="text-red-600 mb-6">{error}</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total users"
          value={stats?.total_users}
          icon={Users}
          color="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Active users"
          value={stats?.active_users}
          icon={Users}
          color="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Total accounts"
          value={stats?.total_accounts}
          icon={Layers}
          color="bg-violet-50 text-violet-600"
        />
        <StatCard
          label="Audit events"
          value={stats?.recent_audit_events}
          icon={Activity}
          color="bg-amber-50 text-amber-600"
        />
      </div>
    </main>
  )
}
