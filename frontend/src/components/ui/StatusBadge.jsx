const config = {
  ACTIVE:    { label: 'Active',    className: 'bg-emerald-100 text-emerald-700' },
  FROZEN:    { label: 'Frozen',    className: 'bg-blue-100 text-blue-700' },
  CLOSED:    { label: 'Closed',    className: 'bg-slate-100 text-slate-500' },
  CANCELLED: { label: 'Cancelled', className: 'bg-red-100 text-red-600' },
  PENDING:   { label: 'Pending',   className: 'bg-amber-100 text-amber-700' },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-100 text-emerald-700' },
  FAILED:    { label: 'Failed',    className: 'bg-red-100 text-red-700' },
  REVERSED:  { label: 'Reversed',  className: 'bg-slate-100 text-slate-500' },
}

export default function StatusBadge({ status }) {
  const { label, className } = config[status] ?? { label: status, className: 'bg-slate-100 text-slate-500' }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
      aria-label={`Status: ${label}`}
    >
      {label}
    </span>
  )
}
