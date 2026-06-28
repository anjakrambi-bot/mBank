import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowLeftRight,
  ChevronRight,
  Filter,
} from 'lucide-react'
import { fetchTransactions, resetTransactions } from '../store/slices/transactionsSlice'
import Loader from '../components/ui/Loader'

const TYPE_FILTERS = [
  { label: 'All', value: '' },
  { label: 'Deposits', value: 'DEPOSIT' },
  { label: 'Withdrawals', value: 'WITHDRAWAL' },
  { label: 'Transfers', value: 'TRANSFER' },
]

const TYPE_META = {
  DEPOSIT: {
    label: 'Deposit',
    icon: <ArrowDownLeft size={16} className="text-emerald-600" aria-hidden="true" />,
    bg: 'bg-emerald-50',
    amountClass: 'text-emerald-700',
    sign: '+',
  },
  WITHDRAWAL: {
    label: 'Withdrawal',
    icon: <ArrowUpRight size={16} className="text-red-500" aria-hidden="true" />,
    bg: 'bg-red-50',
    amountClass: 'text-red-600',
    sign: '-',
  },
  TRANSFER: {
    label: 'Transfer',
    icon: <ArrowLeftRight size={16} className="text-blue-600" aria-hidden="true" />,
    bg: 'bg-blue-50',
    amountClass: 'text-blue-700',
    sign: '',
  },
}

function formatAmount(amount, currency, type) {
  const formatted = new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
  const sign = TYPE_META[type]?.sign ?? ''
  return sign + formatted
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const LIMIT = 20

export default function TransactionsPage() {
  const dispatch = useDispatch()
  const [searchParams] = useSearchParams()
  const accountId = searchParams.get('account_id') ?? undefined

  const { list, total, status, error, skip } = useSelector((s) => s.transactions)
  const [activeType, setActiveType] = useState('')
  const [page, setPage] = useState(0)

  useEffect(() => {
    dispatch(fetchTransactions({ accountId, type: activeType || undefined, skip: page * LIMIT, limit: LIMIT }))
    return () => dispatch(resetTransactions())
  }, [dispatch, accountId, activeType, page])

  const totalPages = Math.ceil(total / LIMIT)

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <h1 className="text-lg font-bold text-slate-900">Transactions</h1>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8" aria-labelledby="transactions-heading">
        {/* Filter bar */}
        <div className="flex items-center gap-2 mb-6 flex-wrap" role="group" aria-label="Filter by type">
          <Filter size={14} className="text-slate-400" aria-hidden="true" />
          {TYPE_FILTERS.map(({ label, value }) => (
            <button
              key={value}
              onClick={() => { setActiveType(value); setPage(0) }}
              className={[
                'px-3 py-1.5 rounded-full text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                activeType === value
                  ? 'bg-blue-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300',
              ].join(' ')}
              aria-pressed={activeType === value}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Transaction list */}
        {status === 'loading' && <Loader />}

        {status === 'error' && (
          <p role="alert" className="text-red-600 text-sm">{error}</p>
        )}

        {status === 'success' && list.length === 0 && (
          <div className="text-center py-16 text-slate-400">
            <p className="text-sm">No transactions found.</p>
            <Link to="/transfer" className="mt-3 inline-block text-blue-600 text-sm hover:underline">
              Make your first transaction
            </Link>
          </div>
        )}

        {status === 'success' && list.length > 0 && (
          <>
            <ul className="space-y-2" aria-label="Transaction list">
              {list.map((txn) => {
                const meta = TYPE_META[txn.type] ?? TYPE_META.TRANSFER
                return (
                  <li key={txn.id}>
                    <Link
                      to={`/transactions/${txn.id}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white
                                 px-4 py-3 hover:border-blue-300 hover:shadow-sm transition-all
                                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                      aria-label={`${meta.label} of ${formatAmount(txn.amount, txn.currency, txn.type)} on ${formatDate(txn.created_at)}`}
                    >
                      <span className={`w-8 h-8 rounded-full ${meta.bg} flex items-center justify-center flex-shrink-0`}>
                        {meta.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900">{meta.label}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {txn.description ?? txn.reference}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <div className="text-right">
                          <p className={`text-sm font-bold ${meta.amountClass}`}>
                            {formatAmount(txn.amount, txn.currency, txn.type)}
                          </p>
                          <p className="text-xs text-slate-400">{formatDate(txn.created_at)}</p>
                        </div>
                        <ChevronRight size={14} className="text-slate-400" aria-hidden="true" />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>

            {/* Pagination */}
            {totalPages > 1 && (
              <nav className="flex items-center justify-between mt-6" aria-label="Pagination">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200
                             text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed
                             focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Previous page"
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Previous
                </button>
                <span className="text-xs text-slate-500">
                  Page {page + 1} of {totalPages} &middot; {total} total
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200
                             text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed
                             focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Next page"
                >
                  Next <ArrowRight size={14} aria-hidden="true" />
                </button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  )
}
