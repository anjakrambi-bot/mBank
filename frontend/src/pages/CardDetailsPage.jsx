import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, CreditCard } from 'lucide-react'
import {
  fetchCard,
  freezeCard,
  unfreezeCard,
  cancelCard,
  clearCurrent,
  clearActionError,
} from '../store/slices/cardsSlice'
import Loader from '../components/ui/Loader'
import StatusBadge from '../components/ui/StatusBadge'
import Button from '../components/ui/Button'
import ConfirmModal from '../components/ui/ConfirmModal'

const BRAND_COLORS = {
  VISA:       'from-blue-600 to-blue-800',
  MASTERCARD: 'from-rose-600 to-orange-500',
}

const BRAND_LABEL = { VISA: 'Visa', MASTERCARD: 'Mastercard' }

function formatExpiry(month, year) {
  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`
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

export default function CardDetailsPage() {
  const { id } = useParams()
  const dispatch = useDispatch()
  const { current, currentStatus, error, actionError } = useSelector((s) => s.cards)

  const [confirmAction, setConfirmAction] = useState(null) // 'freeze' | 'unfreeze' | 'cancel'
  const [acting, setActing] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    dispatch(fetchCard(id))
    return () => {
      controller.abort()
      dispatch(clearCurrent())
    }
  }, [id, dispatch])

  useEffect(() => {
    dispatch(clearActionError())
  }, [dispatch])

  const handleAction = async () => {
    if (!confirmAction) return
    setActing(true)
    if (confirmAction === 'freeze') await dispatch(freezeCard(id))
    if (confirmAction === 'unfreeze') await dispatch(unfreezeCard(id))
    if (confirmAction === 'cancel') await dispatch(cancelCard(id))
    setActing(false)
    setConfirmAction(null)
  }

  if (currentStatus === 'loading' || currentStatus === 'idle') return <Loader />

  if (currentStatus === 'error') {
    return (
      <main className="max-w-xl mx-auto px-4 py-10" aria-live="assertive">
        <p className="text-red-600 text-sm">{error ?? 'Failed to load card.'}</p>
        <Link to="/cards" className="mt-4 inline-block text-blue-600 text-sm hover:underline">
          Back to cards
        </Link>
      </main>
    )
  }

  if (!current) return null

  const isFrozen = current.status === 'FROZEN'
  const isCancelled = current.status === 'CANCELLED'
  const gradientClass = BRAND_COLORS[current.brand] ?? 'from-slate-600 to-slate-800'

  const confirmMessages = {
    freeze:   { title: 'Freeze card?',  body: 'You won\'t be able to use this card until you unfreeze it.' },
    unfreeze: { title: 'Unfreeze card?', body: 'This will re-activate the card for payments.' },
    cancel:   { title: 'Cancel card?',  body: 'This is permanent — the card cannot be reactivated after cancellation.' },
  }

  return (
    <main className="max-w-xl mx-auto px-4 py-10" aria-labelledby="card-detail-heading">
      <Link
        to="/cards"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 mb-6
                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        aria-label="Back to cards list"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Cards
      </Link>

      {/* Card visual */}
      <div
        className={`rounded-2xl p-6 text-white bg-gradient-to-br ${gradientClass} mb-6
          ${isCancelled ? 'opacity-50' : ''}`}
        role="img"
        aria-label={`${BRAND_LABEL[current.brand]} card ending ${current.last4}`}
      >
        <div className="flex items-center justify-between mb-8">
          <CreditCard size={28} aria-hidden="true" />
          <span className="text-sm font-semibold tracking-widest uppercase opacity-80">
            {BRAND_LABEL[current.brand]}
          </span>
        </div>
        <p className="font-mono text-2xl tracking-widest mb-6">
          •••• •••• •••• {current.last4}
        </p>
        <div className="flex justify-between items-end">
          <div>
            <p className="text-xs opacity-60 mb-0.5">Expires</p>
            <p className="font-mono">{formatExpiry(current.expiry_month, current.expiry_year)}</p>
          </div>
          <StatusBadge status={current.status} />
        </div>
      </div>

      {/* Details */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-1 mb-6">
        <h1 id="card-detail-heading" className="sr-only">Card details</h1>
        <DetailRow label="Brand" value={BRAND_LABEL[current.brand] ?? current.brand} />
        <DetailRow label="Last 4 digits" value={current.last4} mono />
        <DetailRow label="Expiry" value={formatExpiry(current.expiry_month, current.expiry_year)} mono />
        <DetailRow label="Status" value={<StatusBadge status={current.status} />} />
        <DetailRow label="Issued" value={formatDate(current.created_at)} />
        <DetailRow label="Last updated" value={formatDate(current.updated_at)} />
      </div>

      {actionError && (
        <p role="alert" className="text-red-600 text-sm mb-4">{actionError}</p>
      )}

      {/* Actions */}
      {!isCancelled && (
        <div className="flex flex-col sm:flex-row gap-3" role="group" aria-label="Card actions">
          {isFrozen ? (
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setConfirmAction('unfreeze')}
            >
              Unfreeze Card
            </Button>
          ) : (
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setConfirmAction('freeze')}
            >
              Freeze Card
            </Button>
          )}
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => setConfirmAction('cancel')}
          >
            Cancel Card
          </Button>
        </div>
      )}

      {isCancelled && (
        <p role="status" className="text-sm text-slate-500 bg-slate-50 rounded-lg px-4 py-3">
          This card has been permanently cancelled and cannot be reactivated.
        </p>
      )}

      {/* Confirmation modal */}
      {confirmAction && (
        <ConfirmModal
          isOpen
          title={confirmMessages[confirmAction].title}
          message={confirmMessages[confirmAction].body}
          confirmLabel={confirmAction === 'cancel' ? 'Yes, cancel it' : 'Confirm'}
          variant={confirmAction === 'cancel' ? 'danger' : 'primary'}
          loading={acting}
          onConfirm={handleAction}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </main>
  )
}
