'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { getMe, login as authLogin, register as authRegister, loginWithGoogle as authGoogle, logout as authLogout, setAccessToken } from './auth'
import { API_BASE } from './config'

type User = {
  id: number
  email: string
  full_name: string
  subscription_tier?: 'free' | 'operator' | 'quant'
  is_active: boolean
}

export function isPaid(user: User | null): boolean {
  return user?.subscription_tier === 'operator' || user?.subscription_tier === 'quant'
}

type AuthCtx = {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, fullName: string) => Promise<void>
  loginWithGoogle: (credential: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // On mount, try silent refresh via httpOnly cookie to restore session
  useEffect(() => {
    const restore = async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        })
        if (res.ok) {
          const data = await res.json()
          setAccessToken(data.access_token)
          const me = await getMe()
          setUser(me)
        }
      } catch {}
      setLoading(false)
    }
    restore()
  }, [])

  const login = async (email: string, password: string) => {
    await authLogin(email, password)
    const me = await getMe()
    setUser(me)
  }

  const register = async (email: string, password: string, fullName: string) => {
    await authRegister(email, password, fullName)
    const me = await getMe()
    setUser(me)
  }

  const loginWithGoogle = async (credential: string) => {
    await authGoogle(credential)
    const me = await getMe()
    setUser(me)
  }

  const logout = async () => {
    await authLogout()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be inside AuthProvider')
  return ctx
}
