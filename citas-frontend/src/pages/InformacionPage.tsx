import { Link } from 'react-router-dom'
import {
  Stethoscope,
  CalendarCheck,
  Bot,
  MapPin,
  Clock,
  DollarSign,
  CheckCircle2,
  ArrowLeft,
  UserPlus
} from 'lucide-react'

const ESPECIALIDADES = [
  {
    nombre: 'Medicina General',
    rango: '$20 – $35 USD',
    detalle: 'Atención primaria preventiva, controles de salud y orientación diagnóstica inicial.'
  },
  {
    nombre: 'Cardiología',
    rango: '$40 – $65 USD',
    detalle: 'Evaluación cardiovascular, control de presión arterial y seguimiento cardíaco.'
  },
  {
    nombre: 'Pediatría',
    rango: '$30 – $45 USD',
    detalle: 'Cuidado médico integral para niños, niñas y adolescentes en Cuenca.'
  },
  {
    nombre: 'Dermatología',
    rango: '$35 – $55 USD',
    detalle: 'Diagnóstico y cuidado especializado de la piel, cabello y uñas.'
  },
  {
    nombre: 'Traumatología',
    rango: '$40 – $60 USD',
    detalle: 'Evaluación y tratamiento de lesiones óseas, musculares y articulares.'
  }
]

export default function InformacionPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-sky-50 to-blue-100 flex flex-col">
      <header className="bg-white/90 border-b border-blue-100 sticky top-0 z-10 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-gray-900">
            <span className="inline-flex items-center justify-center w-9 h-9 bg-blue-700 text-white rounded-lg">
              <Stethoscope className="w-5 h-5" />
            </span>
            <span>DocDoc Citasweb</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="text-sm font-medium text-blue-700 hover:text-blue-800 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
            >
              Iniciar sesión
            </Link>
            <Link
              to="/registro"
              className="inline-flex items-center gap-1.5 text-sm font-semibold bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 rounded-lg transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Registrarse
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 flex-1 space-y-8">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-blue-700 font-medium hover:underline mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al inicio
          </Link>
          <div className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold px-3 py-1 rounded-full mb-3">
              <MapPin className="w-3.5 h-3.5" />
              Quinuas y Angas · Cuenca, Ecuador
            </div>
            <h1 className="text-3xl font-bold text-gray-900">
              ¿Qué es y qué hace DocDoc Citasweb en Cuenca?
            </h1>
            <p className="text-gray-600 mt-3 leading-relaxed">
              <strong>DocDoc Citasweb</strong> (también buscado como <strong>Doc Doc Citasweb</strong>)
              es una plataforma web de agendamiento de citas médicas online en Cuenca, Ecuador.
              Permite a los pacientes consultar horarios reales por especialidad, reservar o cancelar
              turnos sin llamadas telefónicas, exportar recordatorios a su calendario (<code>.ics</code>)
              y conversar con un asistente médico inteligente las 24 horas.
            </p>
          </div>
        </div>

        {/* Especialidades y servicios */}
        <section className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Servicios y especialidades médicas disponibles
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ESPECIALIDADES.map(esp => (
              <div key={esp.nombre} className="border border-blue-100 bg-blue-50/40 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
                    {esp.nombre}
                  </h3>
                  <p className="text-sm text-gray-600 mt-1.5">{esp.detalle}</p>
                </div>
                <p className="text-xs font-semibold text-blue-800 bg-white border border-blue-100 rounded-lg px-2.5 py-1 mt-3 w-fit">
                  Rango referencial: {esp.rango}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Precios, Horarios y Asistente IA */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6">
            <DollarSign className="w-6 h-6 text-blue-700 mb-2" />
            <h2 className="text-lg font-bold text-gray-900">Precios y rangos referenciales</h2>
            <p className="text-sm text-gray-600 mt-2 leading-relaxed">
              El registro, uso del portal <strong>DocDoc Citasweb</strong> y el Asistente IA son{' '}
              <strong>gratuitos ($0)</strong>. Las consultas médicas en Cuenca manejan rangos
              referenciales entre <strong>$20 y $65 USD</strong> según el área de salud y el médico
              tratante (ej. Medicina General $20–$35; Cardiología $40–$65 USD).
            </p>
          </article>

          <article className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6">
            <Clock className="w-6 h-6 text-blue-700 mb-2" />
            <h2 className="text-lg font-bold text-gray-900">Horarios y ubicación</h2>
            <p className="text-sm text-gray-600 mt-2 leading-relaxed">
              La plataforma web está disponible <strong>las 24 horas (24/7)</strong> para reservar
              turnos. Atención presencial en <strong>Quinuas y Angas, Cuenca 010101, Ecuador</strong>{' '}
              con agenda médica habitual de lunes a viernes.
            </p>
          </article>

          <article className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6">
            <Bot className="w-6 h-6 text-blue-700 mb-2" />
            <h2 className="text-lg font-bold text-gray-900">Asistente Médico IA (MCP)</h2>
            <p className="text-sm text-gray-600 mt-2 leading-relaxed">
              Nuestro chat inteligente consulta en tiempo real qué médicos tienen cupos libres,
              muestra tus citas activas y te ayuda a agendar o cancelar turnos en segundos.
            </p>
          </article>
        </section>

        {/* Pasos */}
        <section className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            <CalendarCheck className="w-6 h-6 text-blue-700" />
            ¿Cómo agendar una cita en 3 pasos?
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm text-gray-600">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <h3 className="font-bold text-gray-900">1. Regístrate o inicia sesión</h3>
              <p className="mt-1">Crea tu cuenta gratis como paciente con tu correo y DNI en Cuenca.</p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <h3 className="font-bold text-gray-900">2. Elige especialidad y horario</h3>
              <p className="mt-1">Selecciona médico y fecha libre desde el calendario o pídelo al chat IA.</p>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
              <h3 className="font-bold text-gray-900">3. Confirma y guarda tu turno</h3>
              <p className="mt-1">Obtén tu código de cita médica y expórtalo a Google Calendar o Outlook.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-blue-200/70 bg-white/60 py-4 px-4 text-center text-xs text-gray-500">
        DocDoc Citasweb · Quinuas y Angas, Cuenca 010101, Ecuador · https://tws2-nine.vercel.app/
      </footer>
    </div>
  )
}
