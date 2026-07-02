'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/lib/AuthContext'
import ZenithLogo from '@/components/ZenithLogo'

export default function LoginPage() {
  const { login, register } = useAuth()
  const router = useRouter()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(email, password, fullName)
      }
      router.push('/')
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex items-center gap-2.5 justify-center mb-8">
          <ZenithLogo size={28} />
          <span className="text-bright font-semibold text-lg tracking-wide">ZENITH</span>
        </div>

        {/* Card */}
        <div className="bg-card border border-border-base rounded-2xl p-6">
          {/* Toggle */}
          <div className="flex gap-1 bg-panel rounded-lg p-0.5 mb-6">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError('') }}
                className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  mode === m
                    ? 'bg-card text-bright shadow-sm'
                    : 'text-subtle hover:text-body'
                }`}
              >
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode === 'register' && (
              <div>
                <label className="text-label text-[9px] font-semibold uppercase tracking-[1px] mb-1 block">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Your name"
                  className="w-full bg-panel border border-border-base rounded-lg px-3 py-2 text-body text-[12px] placeholder:text-subtle focus:outline-none focus:border-accent-blue transition-colors"
                />
              </div>
            )}

            <div>
              <label className="text-label text-[9px] font-semibold uppercase tracking-[1px] mb-1 block">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full bg-panel border border-border-base rounded-lg px-3 py-2 text-body text-[12px] placeholder:text-subtle focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>

            <div>
              <label className="text-label text-[9px] font-semibold uppercase tracking-[1px] mb-1 block">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-panel border border-border-base rounded-lg px-3 py-2 text-body text-[12px] placeholder:text-subtle focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>

            {error && (
              <p className="text-loss text-[10px] bg-loss/10 border border-loss/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-1 w-full bg-accent-blue hover:bg-accent-blue/90 text-white font-semibold text-[12px] py-2.5 rounded-lg transition-colors disabled:opacity-50"
            >
              {loading ? '…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>
        </div>

        <p className="text-subtle text-[9px] text-center mt-4">
          Your broker credentials are never stored by Zenith.
        </p>
      </div>
    </div>
  )
}
