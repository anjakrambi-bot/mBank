import { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { ChevronRight, PiggyBank, Wallet } from 'lucide-react'
import { fetchAccounts, openAccount } from '../store/slices/accountsSlice'
import Loader from '../components/ui/Loader'
import StatusBadge from '../components/ui/StatusBadge'
import Button from '../components/ui/Button'

const TYPE_ICON = {
  CHECKING: <Wallet size={20} className="text-blue-600" aria-hidden="true" />,
  SAVINGS:  <PiggyBank size={20} className="text-emerald-600" aria-hidden="true" />,
}

function maskNumber(num) {
  return num.slice(0, 4) + ' •••• ' + num.slice(-4)
}

function formatBalance(amount, currency) {
  return new Intl.NumberFormat('sr-RS', {
    style: 'currency',
    currency: currency ?? 'EUR',
    minimumFractionDigits: 2,
  }).format(amount)
}

export default function AccountsPage() {
  const dispatch = useDispatch()
  const { list, totalBalance, status, error } = useSelector((s) => s.accounts)
  const hasSavings = list.some((a) => a.type === 'SAVINGS')

  useEffect(() => {
    dispatch(fetchAccounts())
  }, [dispatch])

  const handleOpenSavings = () => {
    dispatch(openAccount('SAVINGS'))
  }

  if (status === 'loading') return <Loader />

  return (
    <main className="max-w-2xl mx-auto px-4 py-10" aria-labelledby="accounts-heading">
      <div className="flex items-center justify-between mb-6">
        <h1 id="accounts-heading" className="text-2xl font-bold text-slate-900">
          My Accounts
        </h1>
        {!hasSavings && status === 'success' && (
          <Button variant="outline" size="sm" onClick={handleOpenSavings}>
            + Open Savings
          </Button>
        )}
      </div>

      {/* Total balance banner */}
      {totalBalance !== null && (
        <div className="rounded-2xl bg-blue-600 text-white px-6 py-5 mb-6">
          <p className="text-sm opacity-80">Total balance</p>
          <p className="text-3xl font-bold mt-1" aria-live="polite">
            {formatBalance(totalBalance, list[0]?.currency)}
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-red-600 text-sm mb-4">{error}</p>
      )}

      {status === 'success' && list.length === 0 && (
        <p className="text-slate-500 text-center py-10">No accounts found.</p>
      )}

      <ul className="space-y-3" aria-label="Account list">
        {list.map((account) => (
          <li key={account.id}>
            <Link
              to={`/accounts/${account.id}`}
              className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4
                         hover:border-blue-300 hover:shadow-sm transition-all focus-visible:outline-none
                         focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              aria-label={`${account.type === 'CHECKING' ? 'Checking' : 'Savings'} account ending ${account.account_number.slice(-4)}, balance ${formatBalance(account.balance, account.currency)}`}
            >
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                {TYPE_ICON[account.type]}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900 capitalize">
                  {account.type === 'CHECKING' ? 'Checking Account' : 'Savings Account'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">
                  {maskNumber(account.account_number)}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-bold text-slate-900">
                  {formatBalance(account.balance, account.currency)}
                </p>
                <StatusBadge status={account.status} />
              </div>
              <ChevronRight size={16} className="text-slate-400 flex-shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
