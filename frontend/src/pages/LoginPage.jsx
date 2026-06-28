import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { loginThunk, fetchMe } from '../store/slices/authSlice'
import Button from '../components/ui/Button'
import InputField from '../components/ui/InputField'

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { isLoading, error } = useSelector((s) => s.auth)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    const result = await dispatch(loginThunk({ email, password }))
    if (loginThunk.fulfilled.match(result)) {
      await dispatch(fetchMe())
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Branding panel */}
      <div className="hidden lg:flex lg:w-[45%] flex-col justify-between bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900 p-12 text-white">
        <div>
          <BrandLogo />
          <h1 className="mt-12 text-4xl font-bold leading-tight">
            Secure banking,<br />anytime.
          </h1>
          <p className="mt-4 text-blue-200 text-lg leading-relaxed">
            Manage your accounts, transfer funds, and track spending — all in one place.
          </p>
        </div>
        <FeatureGrid />
      </div>

      {/* Form panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-slate-50">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden mb-8">
            <BrandLogo dark />
          </div>

          <div className="auth-card">
            <h2 className="text-2xl font-bold text-slate-900">Welcome back</h2>
            <p className="mt-1 text-sm text-slate-500">Sign in to your mBank account</p>

            {error && (
              <div role="alert" className="mt-5 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <InputField
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />

              <InputField
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                required
                suffix={
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                }
              />

              <Button type="submit" className="w-full mt-2" loading={isLoading}>
                Sign in
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-slate-500">
            Don't have an account?{' '}
            <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700 hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

function BrandLogo({ dark = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md">
        <ShieldCheck size={20} className="text-white" />
      </div>
      <span className={`text-2xl font-bold tracking-tight ${dark ? 'text-slate-900' : 'text-white'}`}>
        mBank
      </span>
    </div>
  )
}

function FeatureGrid() {
  const items = [
    { label: 'Bank-grade security', desc: 'AES-256 + 2FA protection' },
    { label: 'Instant transfers', desc: 'Send money in seconds' },
    { label: 'Spending insights', desc: 'Track every transaction' },
    { label: 'Always available', desc: '99.9% uptime SLA' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((f) => (
        <div key={f.label} className="rounded-xl bg-white/10 backdrop-blur-sm p-4">
          <p className="text-sm font-semibold text-white">{f.label}</p>
          <p className="text-xs text-blue-200 mt-0.5">{f.desc}</p>
        </div>
      ))}
    </div>
  )
}
