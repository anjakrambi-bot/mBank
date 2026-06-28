import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CheckCircle2 } from 'lucide-react'
import { fetchTransaction, clearCurrent } from '../store/slices/transactionsSlice'
import Loader from '../components/ui/Loader'
import StatusBadge from '../components/ui/StatusBadge'

const TYPE_META = {
  DEPOSIT: {
    label: 'Deposit',
    icon: <ArrowDownLeft size={24} className="text-emerald-600" aria-hidden="true" />,
    bg: 'bg-emerald-50',
    amountClass: 'text-emerald-700',
    sign: '+',
  },
  WITHDRAWAL: {
    label: 'Withdrawal',
    icon: <ArrowUpRight size={24} className="text-red-500" aria-hidden="true" />,
    bg: 'bg-red-50',
    amountClass: 'text-red-600',
    sign: '-',
  },
  TRANSFER: {
    label: 'Transfer',
    icon: <ArrowLeftRight size={24} className="text-blue-600" aria-hidden="true" />,
    bg: 'bg-blue-50',
    amountClass: 'text-blue-700',
    sign: '',
  },
}

function formatAmount(amount, currency) {
  return new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
}

function formatDate(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function DetailRow({ label, value, mono = false }) {
  return (
    <div className="flex justify-between items-start py-3 border-b border-slate-100 last:border-0">
      <span className="text-sm text-slate-500 flex-shrink-0 mr-4">{label}</span>
      <span className={`text-sm font-medium text-slate-900 text-right break-all ${mono ? 'font-mono' : ''}`}>
        {value}
      </span>
    </div>
  )
}

export default function TransactionDetailPage() {
  const { id } = useParams()
  const dispatch = useDispatch()
  const { current, currentStatus, error } = useSelector((s) => s.transactions)

  useEffect(() => {
    dispatch(fetchTransaction(id))
    return () => dispatch(clearCurrent())
  }, [id, dispatch])

  if (currentStatus === 'loading' || currentStatus === 'idle') {
    return <Loader />
  }

  if (currentStatus === 'error') {
    return (
      <main className="max-w-xl mx-auto px-4 py-10" aria-live="assertive">
        <p className="text-red-600 text-sm">{error ?? 'Failed to load transaction.'}</p>
        <Link to="/transactions" className="mt-4 inline-block text-blue-600 text-sm hover:underline">
          Back to transactions
        </Link>
      </main>
    )
  }

  if (!current) return null

  const meta = TYPE_META[current.type] ?? TYPE_META.TRANSFER
  const displayAmount = meta.sign + formatAmount(current.amount, current.currency)

  return (
    <main className="max-w-xl mx-auto px-4 py-10" aria-labelledby="txn-detail-heading">
      <Link
        to="/transactions"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-6
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        aria-label="Back to transactions list"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Transactions
      </Link>

      {/* Header card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 mb-6 text-center">
        <div className={`w-14 h-14 rounded-full ${meta.bg} flex items-center justify-center mx-auto mb-3`}>
          {meta.icon}
        </div>
        <p className="text-sm text-slate-500 mb-1">{meta.label}</p>
        <p
          id="txn-detail-heading"
          className={`text-4xl font-bold ${meta.amountClass} mb-2`}
          aria-label={`Amount: ${displayAmount}`}
        >
          {displayAmount}
        </p>
        <div className="flex items-center justify-center gap-1.5">
          {current.status === 'COMPLETED' && (
            <CheckCircle2 size={14} className="text-emerald-500" aria-hidden="true" />
          )}
          <StatusBadge status={current.status} />
        </div>
      </div>

      {/* Details table */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-1">
        <DetailRow label="Reference" value={current.reference} mono />
        <DetailRow label="Date" value={formatDate(current.created_at)} />
        <DetailRow label="Currency" value={current.currency} />
        {current.description && <DetailRow label="Description" value={current.description} />}
        {current.from_account_id && (
          <DetailRow
            label="From account"
            value={
              <Link
                to={`/accounts/${current.from_account_id}`}
                className="text-blue-600 hover:underline font-mono text-sm"
              >
                {current.from_account_id}
              </Link>
            }
          />
        )}
        {current.to_account_id && (
          <DetailRow
            label="To account"
            value={
              <Link
                to={`/accounts/${current.to_account_id}`}
                className="text-blue-600 hover:underline font-mono text-sm"
              >
                {current.to_account_id}
              </Link>
            }
          />
        )}
      </div>
    </main>
  )
}
