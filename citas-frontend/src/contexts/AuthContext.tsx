import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import type { AuthResponse, Rol } from '../types'

interface AuthContextType {
  token: string | null
  usuario: AuthResponse | null
  login: (data: AuthResponse) => void
  logout: () => void
  isAuthenticated: boolean
  hasRole: (role: Rol) => boolean
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))
  const [usuario, setUsuario] = useState<AuthResponse | null>(() => {
    const stored = localStorage.getItem('usuario')
    return stored ? JSON.parse(stored) : null
  })

  const login = (data: AuthResponse) => {
    setToken(data.token)
    setUsuario(data)
    localStorage.setItem('token', data.token)
    localStorage.setItem('usuario', JSON.stringify(data))
  }

  const logout = () => {
    setToken(null)
    setUsuario(null)
    localStorage.removeItem('token')
    localStorage.removeItem('usuario')
  }

  const hasRole = (role: Rol) => usuario?.rol === role

  return (
    <AuthContext.Provider value={{
      token,
      usuario,
      login,
      logout,
      isAuthenticated: !!token,
      hasRole
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}
