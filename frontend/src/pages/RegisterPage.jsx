import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Eye, EyeOff, ShieldCheck, Check, X } from 'lucide-react'
import { registerThunk, fetchMe } from '../store/slices/authSlice'
import Button from '../components/ui/Button'
import InputField from '../components/ui/InputField'

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { label: 'One number', test: (p) => /\d/.test(p) },
]

export default function RegisterPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { isLoading, error } = useSelector((s) => s.auth)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState({})

  const fieldErrors = {
    fullName: touched.fullName && !fullName.trim() ? 'Full name is required' : null,
    email: touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Enter a valid email' : null,
  }

  const allRulesPassed = PASSWORD_RULES.every((r) => r.test(password))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setTouched({ fullName: true, email: true, password: true })
    if (fieldErrors.fullName || fieldErrors.email || !allRulesPassed) return

    const result = await dispatch(
      registerThunk({ full_name: fullName.trim(), email, password })
    )
    if (registerThunk.fulfilled.match(result)) {
      await dispatch(fetchMe())
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md">
            <ShieldCheck size={20} className="text-white" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-slate-900">mBank</span>
        </div>

        <div className="auth-card">
          <h2 className="text-2xl font-bold text-slate-900">Create your account</h2>
          <p className="mt-1 text-sm text-slate-500">
            Start banking securely in seconds.
          </p>

          {error && (
            <div role="alert" className="mt-5 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <InputField
              label="Full name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
              autoComplete="name"
              placeholder="Jane Smith"
              required
              error={fieldErrors.fullName}
            />

            <InputField
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              autoComplete="email"
              placeholder="you@example.com"
              required
              error={fieldErrors.email}
            />

            <div>
              <InputField
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                autoComplete="new-password"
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
              {/* Password strength checklist */}
              {(touched.password || password) && (
                <ul className="mt-2.5 space-y-1">
                  {PASSWORD_RULES.map((rule) => {
                    const ok = rule.test(password)
                    return (
                      <li key={rule.label} className="flex items-center gap-2 text-xs">
                        {ok
                          ? <Check size={12} className="text-green-500 shrink-0" />
                          : <X size={12} className="text-slate-300 shrink-0" />}
                        <span className={ok ? 'text-green-700' : 'text-slate-400'}>
                          {rule.label}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <Button type="submit" className="w-full mt-2" loading={isLoading}>
              Create account
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
