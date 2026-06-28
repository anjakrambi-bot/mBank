import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CheckCircle2 } from 'lucide-react'
import { depositThunk, withdrawThunk, transferThunk } from '../store/slices/transactionsSlice'
import { fetchAccounts } from '../store/slices/accountsSlice'
import Button from '../components/ui/Button'

const TABS = [
  { id: 'transfer', label: 'Send Money', icon: <ArrowLeftRight size={15} aria-hidden="true" /> },
  { id: 'deposit', label: 'Deposit', icon: <ArrowDownLeft size={15} aria-hidden="true" /> },
  { id: 'withdraw', label: 'Withdraw', icon: <ArrowUpRight size={15} aria-hidden="true" /> },
]

function FieldError({ msg }) {
  if (!msg) return null
  return <p role="alert" className="mt-1 text-xs text-red-600">{msg}</p>
}

function AccountSelect({ id, label, value, onChange, accounts }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900
                   focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent
                   bg-white disabled:bg-slate-50 disabled:text-slate-400"
      >
        <option value="">Select account</option>
        {accounts.map((acc) => (
          <option key={acc.id} value={acc.id} disabled={acc.status !== 'ACTIVE'}>
            {acc.type === 'CHECKING' ? 'Checking' : 'Savings'} — {acc.account_number} (
            {new Intl.NumberFormat('sr-RS', { style: 'currency', currency: acc.currency }).format(acc.balance)})
            {acc.status !== 'ACTIVE' ? ` [${acc.status}]` : ''}
          </option>
        ))}
      </select>
    </div>
  )
}

export default function TransferPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { list: accounts, status: accStatus } = useSelector((s) => s.accounts)

  const [tab, setTab] = useState('transfer')
  const [fromAccount, setFromAccount] = useState('')
  const [toAccount, setToAccount] = useState('')        // for deposit/withdraw: account id; for transfer: account number
  const [toAccountNumber, setToAccountNumber] = useState('') // transfer destination
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    if (accStatus === 'idle') dispatch(fetchAccounts())
  }, [dispatch, accStatus])

  function resetForm() {
    setFromAccount('')
    setToAccount('')
    setToAccountNumber('')
    setAmount('')
    setDescription('')
    setError(null)
    setSuccess(null)
  }

  function handleTabChange(newTab) {
    setTab(newTab)
    resetForm()
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    const parsed = parseFloat(amount)
    if (isNaN(parsed) || parsed <= 0) {
      setError('Enter a valid positive amount.')
      return
    }

    setLoading(true)
    let result

    if (tab === 'deposit') {
      if (!toAccount) { setError('Select an account.'); setLoading(false); return }
      result = await dispatch(depositThunk({ accountId: toAccount, amount: parsed, description }))
    } else if (tab === 'withdraw') {
      if (!fromAccount) { setError('Select an account.'); setLoading(false); return }
      result = await dispatch(withdrawThunk({ accountId: fromAccount, amount: parsed, description }))
    } else {
      if (!fromAccount) { setError('Select a source account.'); setLoading(false); return }
      if (!toAccountNumber.trim()) { setError('Enter the destination account number.'); setLoading(false); return }
      result = await dispatch(transferThunk({
        fromAccountId: fromAccount,
        toAccountNumber: toAccountNumber.trim().toUpperCase(),
        amount: parsed,
        description,
      }))
    }

    setLoading(false)

    if (result.error) {
      setError(result.payload ?? 'Something went wrong. Please try again.')
    } else {
      setSuccess(result.payload)
      dispatch(fetchAccounts()) // refresh balances
    }
  }

  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={32} className="text-emerald-500" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-1">Success!</h1>
          <p className="text-slate-500 text-sm mb-2">
            {tab === 'deposit' ? 'Deposit' : tab === 'withdraw' ? 'Withdrawal' : 'Transfer'} of{' '}
            <strong>
              {new Intl.NumberFormat('sr-RS', { style: 'currency', currency: success.currency }).format(success.amount)}
            </strong>{' '}
            completed.
          </p>
          <p className="text-xs text-slate-400 font-mono mb-6">Ref: {success.reference}</p>
          <div className="flex flex-col gap-2">
            <Link
              to={`/transactions/${success.id}`}
              className="px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium
                         hover:bg-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              View receipt
            </Link>
            <button
              onClick={resetForm}
              className="px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium
                         hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              Make another transaction
            </button>
            <Link
              to="/dashboard"
              className="text-sm text-slate-500 hover:underline mt-1"
            >
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <h1 className="text-lg font-bold text-slate-900">Move Money</h1>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 sm:px-6 py-8">
        {/* Tab bar */}
        <div className="flex rounded-xl border border-slate-200 bg-white p-1 mb-6" role="tablist">
          {TABS.map(({ id, label, icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => handleTabChange(id)}
              className={[
                'flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium rounded-lg transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                tab === id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800',
              ].join(' ')}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {/* Form */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <form onSubmit={handleSubmit} noValidate aria-label={`${TABS.find(t => t.id === tab)?.label} form`}>
            {/* Deposit: choose destination account */}
            {tab === 'deposit' && (
              <div className="space-y-4">
                <AccountSelect
                  id="deposit-account"
                  label="Credit to account"
                  value={toAccount}
                  onChange={setToAccount}
                  accounts={accounts}
                />
              </div>
            )}

            {/* Withdraw: choose source account */}
            {tab === 'withdraw' && (
              <div className="space-y-4">
                <AccountSelect
                  id="withdraw-account"
                  label="Debit from account"
                  value={fromAccount}
                  onChange={setFromAccount}
                  accounts={accounts}
                />
              </div>
            )}

            {/* Transfer: source + destination account number */}
            {tab === 'transfer' && (
              <div className="space-y-4">
                <AccountSelect
                  id="from-account"
                  label="From account"
                  value={fromAccount}
                  onChange={setFromAccount}
                  accounts={accounts}
                />
                <div>
                  <label htmlFor="to-account-number" className="block text-sm font-medium text-slate-700 mb-1">
                    Destination account number
                  </label>
                  <input
                    id="to-account-number"
                    type="text"
                    value={toAccountNumber}
                    onChange={(e) => setToAccountNumber(e.target.value)}
                    placeholder="e.g. MB1A2B3C4D5E6F7G"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900
                               focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent
                               placeholder:text-slate-400 placeholder:font-sans"
                    aria-describedby="account-number-hint"
                  />
                  <p id="account-number-hint" className="mt-1 text-xs text-slate-400">
                    Enter the full account number of the recipient
                  </p>
                </div>
              </div>
            )}

            {/* Amount */}
            <div className="mt-4">
              <label htmlFor="amount" className="block text-sm font-medium text-slate-700 mb-1">
                Amount (EUR)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none" aria-hidden="true">€</span>
                <input
                  id="amount"
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-300 pl-7 pr-3 py-2.5 text-sm text-slate-900
                             focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent
                             placeholder:text-slate-400"
                  aria-label="Amount in euros"
                />
              </div>
            </div>

            {/* Description */}
            <div className="mt-4">
              <label htmlFor="description" className="block text-sm font-medium text-slate-700 mb-1">
                Description <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={255}
                placeholder="e.g. Rent, utilities…"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900
                           focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent
                           placeholder:text-slate-400"
              />
            </div>

            {error && (
              <div role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full mt-6"
              loading={loading}
              disabled={accStatus === 'loading'}
            >
              {tab === 'deposit' ? 'Deposit' : tab === 'withdraw' ? 'Withdraw' : 'Send Money'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
