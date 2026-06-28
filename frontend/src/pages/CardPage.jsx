import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { ChevronRight, CreditCard, Plus, X } from 'lucide-react'
import { fetchCards, issueCard, clearActionError } from '../store/slices/cardsSlice'
import { fetchAccounts } from '../store/slices/accountsSlice'
import Loader from '../components/ui/Loader'
import StatusBadge from '../components/ui/StatusBadge'
import Button from '../components/ui/Button'
import Modal from '../components/ui/Modal'
import SelectField from '../components/ui/SelectField'

const BRAND_COLORS = {
  VISA:       'from-blue-600 to-blue-800',
  MASTERCARD: 'from-rose-600 to-orange-500',
}

const BRAND_LABEL = { VISA: 'Visa', MASTERCARD: 'Mastercard' }

function formatExpiry(month, year) {
  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`
}

function CardTile({ card }) {
  const gradientClass = BRAND_COLORS[card.brand] ?? 'from-slate-600 to-slate-800'
  const isCancelled = card.status === 'CANCELLED'

  return (
    <Link
      to={`/cards/${card.id}`}
      className={`block rounded-2xl p-5 text-white bg-gradient-to-br ${gradientClass}
        ${isCancelled ? 'opacity-50' : 'hover:opacity-90'}
        transition-opacity focus-visible:outline-none focus-visible:ring-2
        focus-visible:ring-white focus-visible:ring-offset-2`}
      aria-label={`${BRAND_LABEL[card.brand]} card ending ${card.last4}, status ${card.status}`}
    >
      <div className="flex items-center justify-between mb-6">
        <span className="text-xs font-semibold tracking-widest uppercase opacity-70">
          {BRAND_LABEL[card.brand]}
        </span>
        <StatusBadge status={card.status} />
      </div>

      <p className="font-mono text-lg tracking-widest mb-4" aria-label={`Card number ending ${card.last4}`}>
        •••• •••• •••• {card.last4}
      </p>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs opacity-60 mb-0.5">Expires</p>
          <p className="font-mono text-sm">{formatExpiry(card.expiry_month, card.expiry_year)}</p>
        </div>
        <ChevronRight size={16} className="opacity-60" aria-hidden="true" />
      </div>
    </Link>
  )
}

export default function CardPage() {
  const dispatch = useDispatch()
  const { list, status, error, actionError } = useSelector((s) => s.cards)
  const { list: accounts } = useSelector((s) => s.accounts)

  const [showModal, setShowModal] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('VISA')
  const [issuing, setIssuing] = useState(false)

  useEffect(() => {
    dispatch(fetchCards())
    dispatch(fetchAccounts())
  }, [dispatch])

  const accountOptions = accounts
    .filter((a) => a.status === 'ACTIVE')
    .map((a) => ({
      value: a.id,
      label: `${a.type === 'CHECKING' ? 'Checking' : 'Savings'} ···· ${a.account_number.slice(-4)}`,
    }))

  const handleOpenModal = () => {
    dispatch(clearActionError())
    setSelectedAccount(accountOptions[0]?.value ?? '')
    setSelectedBrand('VISA')
    setShowModal(true)
  }

  const handleIssue = async () => {
    if (!selectedAccount) return
    setIssuing(true)
    const result = await dispatch(issueCard({ accountId: selectedAccount, brand: selectedBrand }))
    setIssuing(false)
    if (!result.error) {
      setShowModal(false)
    }
  }

  if (status === 'loading') return <Loader />

  return (
    <main className="max-w-2xl mx-auto px-4 py-10" aria-labelledby="cards-heading">
      <div className="flex items-center justify-between mb-6">
        <h1 id="cards-heading" className="text-2xl font-bold text-slate-900">My Cards</h1>
        {accountOptions.length > 0 && (
          <Button size="sm" onClick={handleOpenModal} aria-label="Issue a new card">
            <Plus size={14} aria-hidden="true" />
            New Card
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-red-600 text-sm mb-4">{error}</p>
      )}

      {status === 'success' && list.length === 0 && (
        <div className="text-center py-16 text-slate-400">
          <CreditCard size={40} className="mx-auto mb-3 opacity-40" aria-hidden="true" />
          <p className="text-sm">No cards yet. Issue your first card above.</p>
        </div>
      )}

      <ul className="space-y-4" aria-label="Card list">
        {list.map((card) => (
          <li key={card.id}>
            <CardTile card={card} />
          </li>
        ))}
      </ul>

      {/* Issue card modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Issue New Card"
      >
        <div className="space-y-4">
          <SelectField
            id="issue-account"
            label="Account"
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            options={accountOptions}
          />

          <SelectField
            id="issue-brand"
            label="Card brand"
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            options={[
              { value: 'VISA', label: 'Visa' },
              { value: 'MASTERCARD', label: 'Mastercard' },
            ]}
          />

          {actionError && (
            <p role="alert" className="text-red-600 text-sm">{actionError}</p>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setShowModal(false)}
              disabled={issuing}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              onClick={handleIssue}
              loading={issuing}
              disabled={!selectedAccount}
            >
              Issue Card
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  )
}
