import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiGet, apiPost } from './api'

export type AuthUser = {
  user_id: string
  display_name: string
  email: string
  role: 'passenger' | 'driver'
  is_admin?: boolean
  driver_profile?: { driver_id: string }
}

type Credentials = { email: string; password: string }
type Registration = Credentials & {
  display_name: string
  phone?: string
  bio?: string
  make?: string
  model?: string
  color?: string
  registration_number?: string
  passenger_seats?: number
}

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  signIn: (credentials: Credentials) => Promise<void>
  register: (role: 'passenger' | 'driver', details: Registration) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiGet<{ user: AuthUser }>('/api/auth/me')
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const signIn = async (credentials: Credentials) => {
    const response = await apiPost<{ user: AuthUser }>('/api/auth/login', credentials)
    setUser(response.user)
  }

  const register = async (role: 'passenger' | 'driver', details: Registration) => {
    const response = await apiPost<{ user: AuthUser }>(`/api/auth/register/${role}`, details)
    setUser(response.user)
  }

  const signOut = async () => {
    await apiPost('/api/auth/logout', {})
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, register, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}