import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { Rol } from '../types'

interface ProtectedRouteProps {
  roles?: Rol[]
}

export default function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const { isAuthenticated, hasRole } = useAuth()

  if (!isAuthenticated) return <Navigate to="/login" replace />

  if (roles && !roles.some(r => hasRole(r))) {
    return <Navigate to="/sin-permiso" replace />
  }

  return <Outlet />
}
