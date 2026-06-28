import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, Link } from 'react-router-dom'
import {
  ShieldCheck, LogOut, Wallet, PiggyBank, ChevronRight,
  ArrowRight, ArrowLeftRight, Receipt, CreditCard,
  ArrowDownLeft, ArrowUpRight,
} from 'lucide-react'
import { logoutThunk } from '../store/slices/authSlice'
import { fetchAccounts } from '../store/slices/accountsSlice'
import api from '../services/api'
import Button from '../components/ui/Button'
import StatusBadge from '../components/ui/StatusBadge'
import Loader from '../components/ui/Loader'

const ACCOUNT_ICON = {
  CHECKING: <Wallet size={16} className="text-blue-600" aria-hidden="true" />,
  SAVINGS:  <PiggyBank size={16} className="text-emerald-600" aria-hidden="true" />,
}

const TXN_META = {
  DEPOSIT: {
    label: 'Deposit',
    icon: <ArrowDownLeft size={15} className="text-emerald-600" aria-hidden="true" />,
    bg: 'bg-emerald-50',
    amountClass: 'text-emerald-700',
    sign: '+',
  },
  WITHDRAWAL: {
    label: 'Withdrawal',
    icon: <ArrowUpRight size={15} className="text-red-500" aria-hidden="true" />,
    bg: 'bg-red-50',
    amountClass: 'text-red-600',
    sign: '-',
  },
  TRANSFER: {
    label: 'Transfer',
    icon: <ArrowLeftRight size={15} className="text-blue-600" aria-hidden="true" />,
    bg: 'bg-blue-50',
    amountClass: 'text-blue-700',
    sign: '',
  },
}

function formatBalance(amount, currency) {
  return new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
}

function formatAmount(amount, currency, type) {
  const formatted = new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
  return (TXN_META[type]?.sign ?? '') + formatted
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function maskNumber(num) {
  return '•••• ' + num.slice(-4)
}

export default function DashboardPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { user, isLoading: authLoading } = useSelector((s) => s.auth)
  const { list: accounts, totalBalance, status: accStatus } = useSelector((s) => s.accounts)

  const [recentTxns, setRecentTxns] = useState([])
  const [txnStatus, setTxnStatus] = useState('idle')
  const [txnError, setTxnError] = useState(null)

  useEffect(() => {
    dispatch(fetchAccounts())
  }, [dispatch])

  useEffect(() => {
    const controller = new AbortController()
    setTxnStatus('loading')
    api
      .get('/api/transactions?limit=5', { signal: controller.signal })
      .then(({ data }) => {
        setRecentTxns(data.transactions ?? [])
        setTxnStatus('success')
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          setTxnError(err.response?.data?.detail ?? 'Failed to load transactions')
          setTxnStatus('error')
        }
      })
    return () => controller.abort()
  }, [])

  const handleLogout = async () => {
    await dispatch(logoutThunk())
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center" aria-hidden="true">
              <ShieldCheck size={16} className="text-white" />
            </div>
            <span className="text-lg font-bold text-slate-900">mBank</span>
          </div>
          <nav className="hidden sm:flex items-center gap-1" aria-label="Main navigation">
            <Link
              to="/accounts"
              className="px-3 py-1.5 text-sm text-slate-600 rounded-lg hover:bg-slate-100
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Accounts
            </Link>
            <Link
              to="/transactions"
              className="px-3 py-1.5 text-sm text-slate-600 rounded-lg hover:bg-slate-100
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Transactions
            </Link>
            <Link
              to="/cards"
              className="px-3 py-1.5 text-sm text-slate-600 rounded-lg hover:bg-slate-100
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cards
            </Link>
          </nav>
          <Button variant="ghost" size="sm" onClick={handleLogout} loading={authLoading}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10" aria-labelledby="dashboard-heading">
        <div className="mb-8">
          <h1 id="dashboard-heading" className="text-2xl font-bold text-slate-900">
            Good day, {user?.full_name?.split(' ')[0]}
          </h1>
          <p className="text-slate-500 mt-1">Here's an overview of your finances.</p>
        </div>

        {/* Quick actions */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          <Link
            to="/transfer"
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3
                       hover:border-blue-300 hover:shadow-sm transition-all
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0">
              <ArrowLeftRight size={16} className="text-blue-600" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Send Money</p>
              <p className="text-xs text-slate-400">Transfer or deposit</p>
            </div>
          </Link>
          <Link
            to="/transactions"
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3
                       hover:border-blue-300 hover:shadow-sm transition-all
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0">
              <Receipt size={16} className="text-slate-600" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">History</p>
              <p className="text-xs text-slate-400">All transactions</p>
            </div>
          </Link>
          <Link
            to="/cards"
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3
                       hover:border-blue-300 hover:shadow-sm transition-all
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="w-9 h-9 rounded-full bg-violet-50 flex items-center justify-center flex-shrink-0">
              <CreditCard size={16} className="text-violet-600" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Cards</p>
              <p className="text-xs text-slate-400">Manage cards</p>
            </div>
          </Link>
        </div>

        {/* Accounts widget */}
        <section aria-labelledby="accounts-widget-heading" className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 id="accounts-widget-heading" className="text-base font-semibold text-slate-900">
              My Accounts
            </h2>
            <Link
              to="/accounts"
              className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              View all <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {accStatus === 'loading' && <Loader />}

          {accStatus === 'success' && (
            <>
              {totalBalance !== null && (
                <div className="rounded-2xl bg-blue-600 text-white px-6 py-5 mb-3">
                  <p className="text-sm opacity-80">Total balance</p>
                  <p
                    className="text-3xl font-bold mt-1"
                    aria-label={`Total balance: ${formatBalance(totalBalance, accounts[0]?.currency)}`}
                    aria-live="polite"
                  >
                    {formatBalance(totalBalance, accounts[0]?.currency)}
                  </p>
                </div>
              )}

              {accounts.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-6">No accounts yet.</p>
              ) : (
                <ul className="space-y-2" aria-label="Accounts summary">
                  {accounts.map((acc) => (
                    <li key={acc.id}>
                      <Link
                        to={`/accounts/${acc.id}`}
                        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white
                                   px-4 py-3 hover:border-blue-300 hover:shadow-sm transition-all
                                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                        aria-label={`${acc.type === 'CHECKING' ? 'Checking' : 'Savings'} account, balance ${formatBalance(acc.balance, acc.currency)}`}
                      >
                        <span className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0">
                          {ACCOUNT_ICON[acc.type]}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900">
                            {acc.type === 'CHECKING' ? 'Checking' : 'Savings'}
                          </p>
                          <p className="text-xs text-slate-400 font-mono">{maskNumber(acc.account_number)}</p>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-sm font-bold text-slate-900">
                            {formatBalance(acc.balance, acc.currency)}
                          </span>
                          <StatusBadge status={acc.status} />
                          <ChevronRight size={14} className="text-slate-400" aria-hidden="true" />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {/* Recent transactions widget */}
        <section aria-labelledby="recent-txn-heading">
          <div className="flex items-center justify-between mb-3">
            <h2 id="recent-txn-heading" className="text-base font-semibold text-slate-900">
              Recent Transactions
            </h2>
            <Link
              to="/transactions"
              className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              View all <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {txnStatus === 'loading' && <Loader />}

          {txnStatus === 'error' && (
            <p role="alert" className="text-red-600 text-sm">{txnError}</p>
          )}

          {txnStatus === 'success' && recentTxns.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center">
              <p className="text-slate-400 text-sm">No transactions yet.</p>
              <Link
                to="/transfer"
                className="mt-2 inline-block text-blue-600 text-sm hover:underline
                           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                Make your first transfer
              </Link>
            </div>
          )}

          {txnStatus === 'success' && recentTxns.length > 0 && (
            <ul className="space-y-2" aria-label="Recent transactions">
              {recentTxns.map((txn) => {
                const meta = TXN_META[txn.type] ?? TXN_META.TRANSFER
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
                          {txn.description ?? txn.reference ?? '—'}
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
          )}
        </section>
      </main>
    </div>
  )
}
