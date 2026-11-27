import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import api from '../lib/api'
import type { AuthResponse, Rol, EspecialidadResponse } from '../types'
import { Eye, EyeOff, Loader2, UserPlus } from 'lucide-react'
import toast from 'react-hot-toast'

export default function RegistroPage() {
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rol, setRol] = useState<Rol>('ROLE_PACIENTE')
  const [dni, setDni] = useState('')
  const [telefono, setTelefono] = useState('')

  // Campos específicos para Médico
  const [especialidades, setEspecialidades] = useState<EspecialidadResponse[]>([])
  const [especialidadId, setEspecialidadId] = useState<number | ''>('')
  const [numeroColegiatura, setNumeroColegiatura] = useState('')
  const [consultorio, setConsultorio] = useState('')

  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const { login } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (rol === 'ROLE_MEDICO') {
      api.get('/especialidades?soloActivas=true')
        .then(res => setEspecialidades(res.data))
        .catch(err => console.error('Error cargando especialidades:', err))
    }
  }, [rol])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      // 1. Validaciones previas
      if (rol === 'ROLE_MEDICO') {
        if (!especialidadId) {
          throw new Error('Debes seleccionar una especialidad médica')
        }
        if (!numeroColegiatura.trim()) {
          throw new Error('El número de colegiatura (CMP) es obligatorio')
        }
      }

      // 2. Registro del usuario base
      const { data: usuarioCreado } = await api.post('/auth/registro', {
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        email: email.trim().toLowerCase(),
        password,
        rol
      })

      // 3. Si el rol es PACIENTE y se ingresó DNI, registrar perfil de paciente
      if (rol === 'ROLE_PACIENTE' && dni.trim()) {
        try {
          await api.post('/pacientes', {
            usuarioId: usuarioCreado.id,
            dni: dni.trim(),
            telefono: telefono.trim() || undefined
          })
        } catch (pErr) {
          console.warn('Perfil de paciente se completará posteriormente:', pErr)
        }
      }

      // 4. Si el rol es MEDICO, registrar en tabla de médicos y asignar horarios de atención
      if (rol === 'ROLE_MEDICO') {
        try {
          const { data: medicoCreado } = await api.post('/medicos', {
            usuarioId: usuarioCreado.id,
            especialidadId: Number(especialidadId),
            numeroColegiatura: numeroColegiatura.trim(),
            consultorio: consultorio.trim() || 'Consultorio General',
            duracionCitaMinutos: 30
          })

          // Asignar horarios semanales por defecto (Lunes a Viernes 08:00 a 14:00)
          await api.post(`/medicos/${medicoCreado.id}/horarios`, [
            { diaSemana: 'MONDAY', horaInicio: '08:00:00', horaFin: '14:00:00' },
            { diaSemana: 'TUESDAY', horaInicio: '08:00:00', horaFin: '14:00:00' },
            { diaSemana: 'WEDNESDAY', horaInicio: '08:00:00', horaFin: '14:00:00' },
            { diaSemana: 'THURSDAY', horaInicio: '08:00:00', horaFin: '14:00:00' },
            { diaSemana: 'FRIDAY', horaInicio: '08:00:00', horaFin: '14:00:00' }
          ])
        } catch (mErr: any) {
          console.warn('Perfil médico o turnos se completarán posteriormente:', mErr)
        }
      }

      toast.success('¡Cuenta creada con éxito! Iniciando sesión...')

      // 5. Login automático
      const { data: authData } = await api.post<AuthResponse>('/auth/login', {
        email: email.trim().toLowerCase(),
        password
      })
      login(authData)
      navigate('/')
    } catch (err: any) {
      const msg = err.response?.data?.mensaje || err.response?.data?.error || err.message || 'Error al registrar la cuenta. Verifica los datos.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-8 my-6">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-100 text-blue-700 rounded-full mb-3 shadow-inner">
            <UserPlus className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-gray-800">Crear Nueva Cuenta</h1>
          <p className="text-gray-500 text-sm mt-1">Únete al Sistema del Centro Médico</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nombre y Apellido */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nombre</label>
              <input
                type="text"
                required
                value={nombre}
                onChange={e => setNombre(e.target.value)}
                placeholder="Ej. María"
                className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Apellido</label>
              <input
                type="text"
                required
                value={apellido}
                onChange={e => setApellido(e.target.value)}
                placeholder="Ej. López"
                className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Correo Electrónico</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="tu.email@ejemplo.com"
              className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {/* Contraseña */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Contraseña</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-3 flex items-center text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Rol del usuario */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Tipo de Perfil</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRol('ROLE_PACIENTE')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border text-center transition-all ${
                  rol === 'ROLE_PACIENTE'
                    ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border-gray-200'
                }`}
              >
                👤 Paciente
              </button>
              <button
                type="button"
                onClick={() => setRol('ROLE_MEDICO')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border text-center transition-all ${
                  rol === 'ROLE_MEDICO'
                    ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border-gray-200'
                }`}
              >
                🩺 Personal Médico
              </button>
            </div>
          </div>

          {/* Campos adicionales para Paciente */}
          {rol === 'ROLE_PACIENTE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">DNI / Documento</label>
                <input
                  type="text"
                  required
                  value={dni}
                  onChange={e => setDni(e.target.value)}
                  placeholder="Ej. 12345678"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Teléfono</label>
                <input
                  type="tel"
                  value={telefono}
                  onChange={e => setTelefono(e.target.value)}
                  placeholder="Ej. +51 987654321"
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* Campos adicionales para Personal Médico */}
          {rol === 'ROLE_MEDICO' && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                  Especialidad Médica <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={especialidadId}
                  onChange={e => setEspecialidadId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">-- Selecciona una Especialidad --</option>
                  {especialidades.map(esp => (
                    <option key={esp.id} value={esp.id}>
                      {esp.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    N° Colegiatura (CMP) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={numeroColegiatura}
                    onChange={e => setNumeroColegiatura(e.target.value)}
                    placeholder="Ej. CMP-12345"
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                    Consultorio
                  </label>
                  <input
                    type="text"
                    value={consultorio}
                    onChange={e => setConsultorio(e.target.value)}
                    placeholder="Ej. Cons-102"
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Botón de envío */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60 mt-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Creando cuenta...' : 'Registrarme'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-6 pt-4 border-t border-gray-100">
          ¿Ya tienes una cuenta?{' '}
          <Link to="/login" className="text-blue-700 font-semibold hover:underline">
            Inicia sesión aquí
          </Link>
        </p>
      </div>
    </div>
  )
}
