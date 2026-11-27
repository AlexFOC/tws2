import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  Calendar, Users, Stethoscope, LayoutDashboard,
  ClipboardList, LogOut, User, Menu, X, UserCog, ShieldCheck, CalendarDays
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
    <nav className="bg-blue-800 shadow-lg sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-3 sm:px-4">
        <div className="flex justify-between h-16 items-center gap-2">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 text-white font-bold text-base sm:text-lg flex-shrink-0">
            <Stethoscope className="w-6 h-6 text-blue-200" />
            <span className="hidden sm:inline">Centro Médico</span>
          </Link>

          {/* Nav Links - Desktop */}
          <div className="hidden md:flex items-center gap-0.5 lg:gap-1 flex-wrap overflow-x-auto py-1">
            {hasRole('ROLE_ADMIN') && (
              <Link to="/dashboard" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/dashboard')}`}>
                <LayoutDashboard className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Dashboard</span>
              </Link>
            )}
            <Link to="/citas" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/citas')}`}>
              <Calendar className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Citas</span>
            </Link>
            <Link to="/calendario" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/calendario')}`}>
              <CalendarDays className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Calendario</span>
            </Link>
            {(hasRole('ROLE_ADMIN') || hasRole('ROLE_RECEPCIONISTA')) && (
              <>
                <Link to="/pacientes" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/pacientes')}`}>
                  <Users className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Pacientes</span>
                </Link>
                <Link to="/medicos" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/medicos')}`}>
                  <Stethoscope className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Médicos</span>
                </Link>
              </>
            )}
            {hasRole('ROLE_ADMIN') && (
              <>
                <Link to="/usuarios" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/usuarios')}`}>
                  <UserCog className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Usuarios</span>
                </Link>
                <Link to="/auditoria" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/auditoria')}`}>
                  <ClipboardList className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Auditoría</span>
                </Link>
                <Link to="/supervision" className={`flex items-center gap-1 px-2 lg:px-2.5 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-colors whitespace-nowrap ${isActive('/supervision')}`}>
                  <ShieldCheck className="w-3.5 h-3.5 lg:w-4 lg:h-4 flex-shrink-0" /> <span>Seguridad</span>
                </Link>
              </>
            )}
          </div>

          {/* Usuario y logout */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-blue-100 text-xs lg:text-sm">
              <User className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
              <span className="hidden xl:inline max-w-[120px] truncate">{usuario?.nombreCompleto}</span>
              <span className="bg-blue-700/80 border border-blue-500/30 text-blue-100 text-[11px] px-2 py-0.5 rounded-full font-semibold">
                {usuario?.rol.replace('ROLE_', '')}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="hidden md:flex items-center gap-1 text-blue-100 hover:text-white hover:bg-blue-700 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> <span>Salir</span>
            </button>
            {/* Hamburger mobile */}
            <button onClick={() => setMenuOpen(!menuOpen)} className="md:hidden text-white p-1">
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
          <Link to="/calendario" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
            <CalendarDays className="w-4 h-4" /> Calendario
          </Link>
          {(hasRole('ROLE_ADMIN') || hasRole('ROLE_RECEPCIONISTA')) && (
            <>
              <Link to="/pacientes" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
                <Users className="w-4 h-4" /> Pacientes
              </Link>
              <Link to="/medicos" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
                <Stethoscope className="w-4 h-4" /> Médicos
              </Link>
            </>
          )}
          {hasRole('ROLE_ADMIN') && (
            <>
              <Link to="/usuarios" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
                <UserCog className="w-4 h-4" /> Usuarios
              </Link>
              <Link to="/auditoria" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
                <ClipboardList className="w-4 h-4" /> Auditoría
              </Link>
              <Link to="/supervision" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 text-blue-100 hover:text-white py-2">
                <ShieldCheck className="w-4 h-4" /> Seguridad & MCP
              </Link>
            </>
          )}
          <button onClick={handleLogout} className="flex items-center gap-2 text-blue-100 hover:text-white py-2 w-full">
            <LogOut className="w-4 h-4" /> Cerrar sesión
          </button>
        </div>
      )}
    </nav>
  )
}
