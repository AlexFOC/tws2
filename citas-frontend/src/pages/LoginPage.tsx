import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import api from '../lib/api'
import type { AuthResponse } from '../types'
import {
  Stethoscope,
  Eye,
  EyeOff,
  Loader2,
  CalendarCheck,
  Bot,
  Clock,
  CheckCircle2,
  MapPin
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', { email, password })
      login(data)
      toast.success(`Bienvenido, ${data.nombreCompleto}`)
      navigate('/')
    } catch (err: any) {
      const msg = err.response?.data?.mensaje || 'Credenciales incorrectas. Intenta de nuevo.'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-sky-50 to-blue-100 flex flex-col">
      {/* Zona principal: presentación clínica + acceso */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-14 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Presentación clara para pacientes y buscadores */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 bg-white/85 border border-blue-200 text-blue-800 text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-xs">
              <MapPin className="w-3.5 h-3.5 text-blue-700" />
              Cuenca, Ecuador · Atención Digital 24/7
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight leading-tight">
                DocDoc Citasweb
                <span className="block text-xl sm:text-2xl font-semibold text-blue-700 mt-1">
                  Reserva de Citas Médicas Online en Cuenca
                </span>
              </h1>
              <p className="text-gray-600 text-base sm:text-lg mt-4 leading-relaxed max-w-2xl">
                <strong>DocDoc Citasweb</strong> (también buscado como Doc Doc Citasweb) es la
                plataforma web de agendamiento de citas médicas online en Cuenca, Ecuador, con un
                asistente inteligente que te ayuda a encontrar especialistas, consultar horarios en
                tiempo real y reservar tu turno en minutos.
              </p>
              <div className="mt-4">
                <Link
                  to="/informacion"
                  className="inline-flex items-center text-sm font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                >
                  Ver guía completa de especialidades, precios y preguntas frecuentes →
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              <div className="bg-white/85 backdrop-blur-xs border border-blue-100 rounded-xl p-4 shadow-xs">
                <CalendarCheck className="w-5 h-5 text-blue-700 mb-2" />
                <p className="text-sm font-semibold text-gray-800">Reservas 24/7</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Horarios reales por médico y consultorio.
                </p>
              </div>
              <div className="bg-white/85 backdrop-blur-xs border border-blue-100 rounded-xl p-4 shadow-xs">
                <Bot className="w-5 h-5 text-blue-700 mb-2" />
                <p className="text-sm font-semibold text-gray-800">Asistente Médico IA</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Consulta disponibilidad y agenda por chat.
                </p>
              </div>
              <div className="bg-white/85 backdrop-blur-xs border border-blue-100 rounded-xl p-4 shadow-xs">
                <Clock className="w-5 h-5 text-blue-700 mb-2" />
                <p className="text-sm font-semibold text-gray-800">Gestión de Turnos</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Exporta a calendario (.ics) o cancela al instante.
                </p>
              </div>
            </div>
          </div>

          {/* Tarjeta de inicio de sesión */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl shadow-xl border border-blue-100 w-full max-w-md mx-auto p-7 sm:p-8">
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-100 rounded-full mb-3">
                  <Stethoscope className="w-7 h-7 text-blue-700" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800">Iniciar sesión</h2>
                <p className="text-gray-500 text-sm mt-1">Accede a tu portal clínico de citas</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    placeholder="usuario@centromedico.com"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm pr-10"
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

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-700 hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loading ? 'Ingresando...' : 'Iniciar sesión'}
                </button>
              </form>

              <p className="text-center text-sm text-gray-500 mt-6">
                ¿Necesitas una cuenta?{' '}
                <Link to="/registro" className="text-blue-700 font-medium hover:underline">
                  Regístrate aquí
                </Link>
              </p>
            </div>
          </div>
        </div>

        {/* Sección informativa y Preguntas Frecuentes integrada al diseño */}
        <section
          aria-labelledby="faq-docdoc"
          className="mt-12 lg:mt-16 grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          <article className="bg-white/90 border border-blue-100 rounded-2xl p-6 shadow-sm">
            <h2 id="faq-docdoc" className="text-lg font-bold text-gray-900">
              ¿Qué es DocDoc Citasweb?
            </h2>
            <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
              <strong>DocDoc Citasweb</strong> es una plataforma web de agendamiento de citas médicas
              online en Cuenca, Ecuador, diseñada para conectar pacientes y especialistas sin filas ni
              esperas telefónicas, apoyada por un asistente inteligente con IA (protocolo MCP).
            </p>
          </article>

          <article className="bg-white/90 border border-blue-100 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">¿Qué servicios ofrece?</h2>
            <ul className="mt-2.5 space-y-2 text-sm text-gray-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Consulta general y especialidades:</strong> Medicina General, Cardiología,
                  Pediatría, Dermatología y Traumatología.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Reservas 24/7:</strong> disponibilidad actualizada por médico y horario.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Gestión de turnos y calendario:</strong> control de citas activas,
                  cancelación y descarga en formato <code>.ics</code>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Asistente IA:</strong> ayuda conversacional para buscar horarios y agendar.
                </span>
              </li>
            </ul>
          </article>

          <article className="bg-white/90 border border-blue-100 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">¿Cómo agendar una cita?</h2>
            <div className="mt-2.5 space-y-3 text-sm text-gray-600">
              <div>
                <h3 className="font-semibold text-gray-800">1. Crea tu cuenta o inicia sesión</h3>
                <p>Ingresa con tu correo o regístrate en segundos como paciente en Cuenca.</p>
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">
                  2. Elige especialidad, médico y hora
                </h3>
                <p>Revisa los turnos libres desde la agenda o pídeselo directamente al chat IA.</p>
              </div>
              <div>
                <h3 className="font-semibold text-gray-800">3. Confirma tu turno al instante</h3>
                <p>Recibe tu código de cita y descárgalo en tu calendario personal.</p>
              </div>
            </div>
          </article>

          <article className="bg-white/90 border border-blue-100 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900">
              ¿Cuánto cuesta usar DocDoc Citasweb? (Precios)
            </h2>
            <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
              El registro, la reserva online y el Asistente Médico IA son{' '}
              <strong>gratuitos ($0)</strong>. En consulta presencial, los precios referenciales en
              Cuenca varían según la especialidad y el profesional:
            </p>
            <ul className="mt-2 space-y-1 text-xs text-gray-600">
              <li>• <strong>Medicina General:</strong> $20 – $35 USD</li>
              <li>• <strong>Pediatría:</strong> $30 – $45 USD</li>
              <li>• <strong>Dermatología:</strong> $35 – $55 USD</li>
              <li>• <strong>Traumatología:</strong> $40 – $60 USD</li>
              <li>• <strong>Cardiología:</strong> $40 – $65 USD</li>
            </ul>
            <p className="text-xs text-gray-500 mt-3">
              <Link to="/informacion" className="text-blue-700 font-medium hover:underline">
                Consultar detalle de especialidades, horarios y tarifas →
              </Link>
            </p>
          </article>
        </section>
      </main>

      <footer className="border-t border-blue-200/70 bg-white/60 py-4 px-4 text-center text-xs text-gray-500">
        DocDoc Citasweb · Quinuas y Angas, Cuenca 010101, Ecuador · Plataforma de Agendamiento de
        Citas Médicas Online
      </footer>
    </div>
  )
}
