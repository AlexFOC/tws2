import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  Calendar, Users, Stethoscope, LayoutDashboard,
  ClipboardList, LogOut, User, Menu, X, MessageCircle
} from 'lucide-react'
import { useState } from 'react'

export default function Navbar() {
  const { usuario, logout, hasRole } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const isActive = (path: string) =>
    location.pathname.startsWith(path)
      ? 'bg-blue-700 text-white'
      : 'text-blue-100 hover:bg-blue-700 hover:text-white'

  return (
    <nav className="bg-blue-800 shadow-lg">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex justify-between h-16 items-center">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 text-white font-bold text-lg">
            <Stethoscope className="w-6 h-6" />
            <span className="hidden sm:block">Centro Médico</span>
          </Link>

          {/* Nav Links - Desktop */}
          <div className="hidden md:flex items-center gap-1">
            {hasRole('ROLE_ADMIN') && (
              <Link to="/dashboard" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/dashboard')}`}>
                <LayoutDashboard className="w-4 h-4" /> Dashboard
              </Link>
            )}
            <Link to="/citas" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/citas')}`}>
              <Calendar className="w-4 h-4" /> Citas
            </Link>
            {(hasRole('ROLE_ADMIN') || hasRole('ROLE_RECEPCIONISTA')) && (
              <>
                <Link to="/pacientes" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/pacientes')}`}>
                  <Users className="w-4 h-4" /> Pacientes
                </Link>
                <Link to="/medicos" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/medicos')}`}>
                  <Stethoscope className="w-4 h-4" /> Médicos
                </Link>
              </>
            )}
            {hasRole('ROLE_ADMIN') && (
              <Link to="/auditoria" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/auditoria')}`}>
                <ClipboardList className="w-4 h-4" /> Auditoría
              </Link>
            )}
            <Link to="/chat" className={`flex items-center gap-1 px-3 py-2 rounded text-sm font-medium transition-colors ${isActive('/chat')}`}>
              <MessageCircle className="w-4 h-4" /> Asistente
            </Link>
          </div>

          {/* Usuario y logout */}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 text-blue-100 text-sm">
              <User className="w-4 h-4" />
              <span>{usuario?.nombreCompleto}</span>
              <span className="bg-blue-600 text-blue-100 text-xs px-2 py-0.5 rounded-full">
                {usuario?.rol.replace('ROLE_', '')}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="hidden md:flex items-center gap-1 text-blue-100 hover:text-white hover:bg-blue-700 px-3 py-2 rounded text-sm transition-colors"
            >
              <LogOut className="w-4 h-4" /> Salir
            </button>
            {/* Hamburger mobile */}
            <button onClick={() => setMenuOpen(!menuOpen)} className="md:hidden text-white">
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden bg-blue-900 px-4 py-3 space-y-1">
          {hasRole('ROLE_ADMIN') && (
            <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
              <LayoutDashboard className="w-4 h-4" /> Dashboard
            </Link>
          )}
          <Link to="/citas" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
            <Calendar className="w-4 h-4" /> Citas
          </Link>
          <Link to="/chat" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
            <MessageCircle className="w-4 h-4" /> Asistente
          </Link>
          <button onClick={handleLogout} className="flex items-center gap-2 text-blue-100 hover:text-white py-2 w-full">
            <LogOut className="w-4 h-4" /> Cerrar sesión
          </button>
        </div>
      )}
    </nav>
  )
}
