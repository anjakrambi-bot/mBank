import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, PiggyBank, Wallet } from 'lucide-react'
import { fetchAccount, clearCurrent } from '../store/slices/accountsSlice'
import Loader from '../components/ui/Loader'
import StatusBadge from '../components/ui/StatusBadge'

const TYPE_LABEL = { CHECKING: 'Checking Account', SAVINGS: 'Savings Account' }
const TYPE_ICON = {
  CHECKING: <Wallet size={24} className="text-blue-600" aria-hidden="true" />,
  SAVINGS:  <PiggyBank size={24} className="text-emerald-600" aria-hidden="true" />,
}

function formatBalance(amount, currency) {
  return new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="flex justify-between items-center py-3 border-b border-slate-100 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className={`text-sm font-medium text-slate-900 ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  )
}

export default function AccountDetailPage() {
  const { id } = useParams()
  const dispatch = useDispatch()
  const { current, currentStatus, error } = useSelector((s) => s.accounts)

  useEffect(() => {
    const controller = new AbortController()
    dispatch(fetchAccount(id))
    return () => {
      controller.abort()
      dispatch(clearCurrent())
    }
  }, [id, dispatch])

  if (currentStatus === 'loading' || currentStatus === 'idle') {
    return <Loader />
  }

  if (currentStatus === 'error') {
    return (
      <main className="max-w-xl mx-auto px-4 py-10" aria-live="assertive">
        <p className="text-red-600 text-sm">{error ?? 'Failed to load account.'}</p>
        <Link to="/accounts" className="mt-4 inline-block text-blue-600 text-sm hover:underline">
          Back to accounts
        </Link>
      </main>
    )
  }

  if (!current) return null

  return (
    <main className="max-w-xl mx-auto px-4 py-10" aria-labelledby="account-detail-heading">
      <Link
        to="/accounts"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-6
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        aria-label="Back to accounts list"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Accounts
      </Link>

      {/* Header card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center">
            {TYPE_ICON[current.type]}
          </div>
          <div>
            <h1 id="account-detail-heading" className="text-xl font-bold text-slate-900">
              {TYPE_LABEL[current.type] ?? current.type}
            </h1>
            <StatusBadge status={current.status} />
          </div>
        </div>

        <p className="text-4xl font-bold text-slate-900 mb-1" aria-label={`Balance: ${formatBalance(current.balance, current.currency)}`}>
          {formatBalance(current.balance, current.currency)}
        </p>
        <p className="text-xs text-slate-400">Available balance</p>
      </div>

      {/* Details table */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-1">
        <DetailRow label="Account number" value={current.account_number} mono />
        <DetailRow label="Currency" value={current.currency} />
        <DetailRow label="Type" value={TYPE_LABEL[current.type] ?? current.type} />
        <DetailRow label="Status" value={<StatusBadge status={current.status} />} />
        <DetailRow label="Opened" value={formatDate(current.created_at)} />
        <DetailRow label="Last updated" value={formatDate(current.updated_at)} />
      </div>

      {current.status === 'FROZEN' && (
        <p role="alert" className="mt-4 text-sm text-blue-700 bg-blue-50 rounded-lg px-4 py-3">
          This account is currently frozen. Outgoing transfers are disabled.
          Contact your bank officer to unfreeze it.
        </p>
      )}
    </main>
  )
}
