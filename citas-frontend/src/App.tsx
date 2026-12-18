import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Navbar from './components/Navbar'
import LoginPage from './pages/LoginPage'
import RegistroPage from './pages/RegistroPage'
import DashboardPage from './pages/DashboardPage'
import CitasPage from './pages/CitasPage'
import CalendarioPage from './pages/CalendarioPage'
import MedicosPage from './pages/MedicosPage'
import PacientesPage from './pages/PacientesPage'
import AuditoriaPage from './pages/AuditoriaPage'
import UsuariosPage from './pages/UsuariosPage'
import SeguridadAgentePage from './pages/SeguridadAgentePage'
import InformacionPage from './pages/InformacionPage'
import ChatWidget from './components/ChatWidget'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    }
  }
})

function HomeRedirect() {
  const { hasRole } = useAuth()
  if (hasRole('ROLE_ADMIN')) {
    return <Navigate to="/dashboard" replace />
  }
  return <Navigate to="/citas" replace />
}

function AppLayout() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6 flex-1 w-full">
        <Routes>
          {/* Admin dashboard */}
          <Route element={<ProtectedRoute roles={['ROLE_ADMIN']} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/usuarios" element={<UsuariosPage />} />
            <Route path="/auditoria" element={<AuditoriaPage />} />
            <Route path="/supervision" element={<SeguridadAgentePage />} />
          </Route>

          {/* Rutas compartidas según rol */}
          <Route element={<ProtectedRoute roles={['ROLE_ADMIN', 'ROLE_RECEPCIONISTA']} />}>
            <Route path="/pacientes" element={<PacientesPage />} />
            <Route path="/medicos" element={<MedicosPage />} />
          </Route>

          {/* Rutas autenticadas (todos los roles) */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/citas" element={<CitasPage />} />
            <Route path="/calendario" element={<CalendarioPage />} />
            <Route path="/chat" element={<Navigate to="/citas" replace />} />
            <Route path="/asistente" element={<Navigate to="/citas" replace />} />
          </Route>

          <Route path="/sin-permiso" element={<div className="text-center p-16 text-red-600 font-semibold">No tienes permisos para acceder a esta sección.</div>} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </main>
      {/* Burbuja Flotante del Asistente en la Página Principal y todas las secciones */}
      <ChatWidget />
    </div>
  )
}

function RootRouter() {
  const { isAuthenticated } = useAuth()
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={isAuthenticated ? <Navigate to="/" /> : <LoginPage />} />
        <Route path="/registro" element={isAuthenticated ? <Navigate to="/" /> : <RegistroPage />} />
        <Route path="/informacion" element={<InformacionPage />} />
        <Route path="/*" element={<AppLayout />} />
      </Routes>
    </BrowserRouter>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RootRouter />
        <Toaster position="top-right" />
      </AuthProvider>
    </QueryClientProvider>
  )
}
