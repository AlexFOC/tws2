import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Navbar from './components/Navbar'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import CitasPage from './pages/CitasPage'
import MedicosPage from './pages/MedicosPage'
import PacientesPage from './pages/PacientesPage'
import AuditoriaPage from './pages/AuditoriaPage'
import ChatPage from './pages/ChatPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    }
  }
})

function AppLayout() {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-6 flex-1 w-full">
        <Routes>
          {/* Admin dashboard */}
          <Route element={<ProtectedRoute roles={['ROLE_ADMIN']} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/auditoria" element={<AuditoriaPage />} />
          </Route>

          {/* Rutas compartidas según rol */}
          <Route element={<ProtectedRoute roles={['ROLE_ADMIN', 'ROLE_RECEPCIONISTA']} />}>
            <Route path="/pacientes" element={<PacientesPage />} />
            <Route path="/medicos" element={<MedicosPage />} />
          </Route>

          {/* Rutas autenticadas (todos los roles) */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/citas" element={<CitasPage />} />
            <Route path="/chat" element={<ChatPage />} />
          </Route>

          <Route path="/sin-permiso" element={<div className="text-center p-16 text-red-600 font-semibold">No tienes permisos para acceder a esta sección.</div>} />
        </Routes>
      </main>
    </div>
  )
}

function RootRouter() {
  const { isAuthenticated } = useAuth()
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={isAuthenticated ? <Navigate to="/" /> : <LoginPage />} />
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
