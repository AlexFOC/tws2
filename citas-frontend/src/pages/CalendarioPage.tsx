import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import classicThemePlugin from '@fullcalendar/react/themes/classic'
import esLocale from '@fullcalendar/react/locales/es'

import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import '@fullcalendar/react/themes/classic/palette.css'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import type {
  CitaResponse,
  MedicoResponse,
  EspecialidadResponse,
  SlotDisponibleResponse,
  PacienteResponse
} from '../types'
import {
  generarEnlaceGoogleCalendar,
  descargarArchivoIcs,
  descargarAgendaCompletaIcs
} from '../utils/calendarUtils'
import {
  CalendarDays,
  Plus,
  X,
  Clock,
  User,
  Stethoscope,
  ExternalLink,
  Filter,
  Download,
  CalendarPlus,
  CheckCircle2
} from 'lucide-react'
import toast from 'react-hot-toast'

export default function CalendarioPage() {
  const { usuario, hasRole } = useAuth()
  const queryClient = useQueryClient()
  const calendarRef = useRef<any>(null)

  // Cita recién creada para ofrecimiento de sincronización inmediata
  const [citaCreadaExito, setCitaCreadaExito] = useState<CitaResponse | null>(null)

  // Filtros
  const [especialidadFiltro, setEspecialidadFiltro] = useState<string>('TODAS')
  const [medicoFiltro, setMedicoFiltro] = useState<string>('TODOS')

  // Modales
  const [modalAgendar, setModalAgendar] = useState(false)
  const [citaDetalle, setCitaDetalle] = useState<CitaResponse | null>(null)
  const [dropPending, setDropPending] = useState<{
    info: any
    cita: CitaResponse
    nuevaFechaHora: string
    horaAnterior: string
  } | null>(null)

  // Form Agendar
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<number | ''>('')
  const [especialidadSeleccionada, setEspecialidadSeleccionada] = useState<number | ''>('')
  const [medicoSeleccionado, setMedicoSeleccionado] = useState<number | ''>('')
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>('')
  const [horaSeleccionada, setHoraSeleccionada] = useState<string>('')
  const [motivoConsulta, setMotivoConsulta] = useState<string>('')

  // 1. Consulta de Citas
  const { data: citas = [], isLoading: cargandoCitas } = useQuery<CitaResponse[]>({
    queryKey: ['citas'],
    queryFn: async () => {
      const { data } = await api.get('/citas')
      return data
    }
  })

  // 2. Consulta de Médicos y Especialidades para filtros y agendamiento
  const { data: especialidades = [] } = useQuery<EspecialidadResponse[]>({
    queryKey: ['especialidades-activas'],
    queryFn: async () => {
      const { data } = await api.get('/especialidades?soloActivas=true')
      return data
    }
  })

  const { data: medicos = [] } = useQuery<MedicoResponse[]>({
    queryKey: ['medicos-todos'],
    queryFn: async () => {
      const { data } = await api.get('/medicos')
      return data
    }
  })

  // 3. Consulta de Pacientes (si es Admin o Recepcionista o Médico)
  const { data: pacientes = [] } = useQuery<PacienteResponse[]>({
    queryKey: ['pacientes-todos'],
    queryFn: async () => {
      const { data } = await api.get('/pacientes')
      return data
    },
    enabled: modalAgendar && usuario?.rol !== 'ROLE_PACIENTE'
  })

  // Perfil del paciente logueado (si es ROLE_PACIENTE)
  const { data: miPerfilPaciente } = useQuery<PacienteResponse>({
    queryKey: ['mi-perfil-paciente', usuario?.id],
    queryFn: async () => {
      const { data } = await api.get(`/pacientes/usuario/${usuario?.id}`)
      return data
    },
    enabled: !!usuario?.id && usuario?.rol === 'ROLE_PACIENTE'
  })

  // Slots disponibles para fecha y médico seleccionados
  const { data: slots = [], isLoading: cargandoSlots } = useQuery<SlotDisponibleResponse[]>({
    queryKey: ['slots', medicoSeleccionado, fechaSeleccionada],
    queryFn: async () => {
      const { data } = await api.get(`/medicos/${medicoSeleccionado}/disponibilidad?fecha=${fechaSeleccionada}`)
      return data
    },
    enabled: !!medicoSeleccionado && !!fechaSeleccionada
  })

  // Mutación para Reprogramar (Drag & Drop o manual)
  const reprogramarMutation = useMutation({
    mutationFn: async ({ id, nuevaFechaHoraInicio, motivo }: { id: number; nuevaFechaHoraInicio: string; motivo: string }) => {
      return api.post(`/citas/${id}/reprogramar`, { nuevaFechaHoraInicio, motivo })
    },
    onSuccess: () => {
      toast.success('¡Cita reprogramada exitosamente!')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setDropPending(null)
      setCitaDetalle(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al reprogramar cita')
      if (dropPending) {
        dropPending.info.revert()
        setDropPending(null)
      }
    }
  })

  // Mutación para Agendar
  const agendarMutation = useMutation({
    mutationFn: async () => {
      if (!medicoSeleccionado || !fechaSeleccionada || !horaSeleccionada) {
        throw new Error('Completa los campos requeridos')
      }

      let targetPacienteId: number
      if (usuario?.rol === 'ROLE_PACIENTE') {
        targetPacienteId = miPerfilPaciente?.id || usuario.id
      } else {
        targetPacienteId = pacienteSeleccionado ? Number(pacienteSeleccionado) : (pacientes[0]?.id || 1)
      }

      return api.post('/citas', {
        pacienteId: targetPacienteId,
        medicoId: Number(medicoSeleccionado),
        fechaHoraInicio: `${fechaSeleccionada}T${horaSeleccionada.length === 5 ? horaSeleccionada + ':00' : horaSeleccionada}`,
        motivo: motivoConsulta || 'Consulta médica general'
      })
    },
    onSuccess: (res: any) => {
      const citaCreada = res?.data as CitaResponse
      toast.success('¡Cita médica agendada con éxito!')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalAgendar(false)
      resetForm()
      if (citaCreada) {
        setCitaCreadaExito(citaCreada)
      }
    },
    onError: (err: any) => {
      const msg = err.response?.data?.mensaje || err.message || 'Error al agendar cita'
      toast.error(msg)
    }
  })

  const resetForm = () => {
    setPacienteSeleccionado('')
    setEspecialidadSeleccionada('')
    setMedicoSeleccionado('')
    setFechaSeleccionada('')
    setHoraSeleccionada('')
    setMotivoConsulta('')
  }

  // Filtrado de citas para el calendario
  const citasFiltradas = citas.filter(c => {
    if (especialidadFiltro !== 'TODAS' && c.especialidad !== especialidadFiltro) return false
    if (medicoFiltro !== 'TODOS' && String(c.medicoId) !== medicoFiltro) return false
    return true
  })

  // Mapeo a eventos de FullCalendar
  const eventos = citasFiltradas.map(c => {
    let color = '#2563eb' // Confirmada (Azul)
    if (c.estado === 'PENDIENTE') color = '#d97706' // Ámbar
    if (c.estado === 'ATENDIDA') color = '#16a34a' // Verde
    if (c.estado === 'CANCELADA') color = '#dc2626' // Rojo
    if (c.estado === 'NO_ASISTIO') color = '#6b7280' // Gris

    const puedeMover = hasRole('ROLE_ADMIN') || hasRole('ROLE_MEDICO')

    return {
      id: String(c.id),
      title: `${c.nombrePaciente} - Dr(a). ${c.nombreMedico}`,
      start: c.fechaHoraInicio,
      end: c.fechaHoraFin,
      backgroundColor: color,
      borderColor: color,
      textColor: '#ffffff',
      editable: puedeMover && c.estado !== 'CANCELADA' && c.estado !== 'ATENDIDA',
      extendedProps: {
        cita: c
      }
    }
  })

  // Manejador de Drag & Drop (Mover y reprogramar cita)
  const handleEventDrop = (info: any) => {
    const puedeMover = hasRole('ROLE_ADMIN') || hasRole('ROLE_MEDICO')
    if (!puedeMover) {
      toast.error('Solo el personal médico o administradores pueden reprogramar citas arrastrándolas.')
      info.revert()
      return
    }

    const cita = (info.event.extendedProps as any).cita as CitaResponse
    if (!cita) {
      info.revert()
      return
    }

    if (cita.estado === 'CANCELADA' || cita.estado === 'ATENDIDA') {
      toast.error(`No es posible mover una cita en estado ${cita.estado}`)
      info.revert()
      return
    }

    const nuevaFecha = info.event.start
    if (!nuevaFecha) {
      info.revert()
      return
    }

    // Formatear a ISO local YYYY-MM-DDTHH:mm:ss
    const pad = (n: number) => n.toString().padStart(2, '0')
    const nuevaFechaHoraIso = `${nuevaFecha.getFullYear()}-${pad(nuevaFecha.getMonth() + 1)}-${pad(nuevaFecha.getDate())}T${pad(nuevaFecha.getHours())}:${pad(nuevaFecha.getMinutes())}:00`

    setDropPending({
      info,
      cita,
      nuevaFechaHora: nuevaFechaHoraIso,
      horaAnterior: new Date(cita.fechaHoraInicio).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
    })
  }

  // Manejador de Click en Franja Horaria (Crear cita haciendo clic)
  const handleDateClick = (arg: any) => {
    const fechaHora = arg.date
    const pad = (n: number) => n.toString().padStart(2, '0')
    const fechaStr = `${fechaHora.getFullYear()}-${pad(fechaHora.getMonth() + 1)}-${pad(fechaHora.getDate())}`
    const horaStr = `${pad(fechaHora.getHours())}:${pad(fechaHora.getMinutes())}`

    setFechaSeleccionada(fechaStr)
    // Si se hizo click en vista semanal/diaria tiene hora específica
    if (arg.view.type.includes('timeGrid')) {
      setHoraSeleccionada(horaStr)
    } else {
      setHoraSeleccionada('09:00')
    }

    // Si hay un médico filtrado, preseleccionarlo
    if (medicoFiltro !== 'TODOS') {
      setMedicoSeleccionado(Number(medicoFiltro))
      const med = medicos.find(m => String(m.id) === medicoFiltro)
      if (med) setEspecialidadSeleccionada(med.especialidadId)
    }

    setModalAgendar(true)
  }

  // Click en un evento existente
  const handleEventClick = (clickInfo: any) => {
    const cita = clickInfo.event.extendedProps?.cita as CitaResponse
    if (cita) {
      setCitaDetalle(cita)
    }
  }

  const hoyStr = new Date().toISOString().split('T')[0]

  return (
    <div className="space-y-6">
      {/* Encabezado y Google Calendar Status Hub */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
              <CalendarDays className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-800">Calendario Clínico Interactivo</h1>
              <p className="text-xs text-gray-500">
                Selecciona franjas horarias para agendar turnos o arrastra citas para reprogramarlas
              </p>
            </div>
          </div>
        </div>

        {/* Hub de Sincronización y Exportación */}
        <div className="flex flex-wrap items-center gap-2">
          {citasFiltradas.length > 0 && (
            <button
              onClick={() => {
                setCitaDetalle(citasFiltradas[0])
              }}
              className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all"
              title="Haz clic para ver las opciones de sincronización con Google Calendar"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-blue-600" />
              <span>Añadir a Google Calendar</span>
            </button>
          )}

          <button
            onClick={() => {
              if (citasFiltradas.length === 0) {
                toast.error('No hay citas en el calendario para exportar')
                return
              }
              descargarAgendaCompletaIcs(citasFiltradas, `agenda-citas-${new Date().toISOString().slice(0, 10)}.ics`)
              toast.success(`¡Agenda de ${citasFiltradas.length} turnos descargada en formato .ics!`)
            }}
            className="flex items-center gap-1.5 bg-white border border-gray-300 hover:border-blue-500 hover:bg-blue-50/50 text-gray-700 hover:text-blue-700 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all"
            title="Descargar archivo .ics compatible con Google Calendar, Apple Calendar, Android y Outlook"
          >
            <Download className="w-3.5 h-3.5 text-gray-600" />
            <span>Descargar Agenda (.ics)</span>
          </button>

          <button
            onClick={() => {
              resetForm()
              setModalAgendar(true)
            }}
            className="flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Cita</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros Rápidos */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-3.5 rounded-xl border border-gray-100 shadow-xs text-xs">
        <div className="flex items-center gap-1.5 text-gray-500 font-medium">
          <Filter className="w-3.5 h-3.5" />
          <span>Filtrar por:</span>
        </div>

        {/* Especialidad */}
        <select
          value={especialidadFiltro}
          onChange={e => {
            setEspecialidadFiltro(e.target.value)
            setMedicoFiltro('TODOS')
          }}
          className="border rounded-lg px-2.5 py-1 bg-white outline-none focus:ring-1 focus:ring-blue-500 text-gray-700 font-medium"
        >
          <option value="TODAS">Todas las Especialidades</option>
          {especialidades.map(esp => (
            <option key={esp.id} value={esp.nombre}>{esp.nombre}</option>
          ))}
        </select>

        {/* Médico */}
        <select
          value={medicoFiltro}
          onChange={e => setMedicoFiltro(e.target.value)}
          className="border rounded-lg px-2.5 py-1 bg-white outline-none focus:ring-1 focus:ring-blue-500 text-gray-700 font-medium"
        >
          <option value="TODOS">Todos los Médicos</option>
          {medicos
            .filter(m => especialidadFiltro === 'TODAS' || m.nombreEspecialidad === especialidadFiltro)
            .map(med => (
              <option key={med.id} value={String(med.id)}>
                {med.nombreCompleto} ({med.nombreEspecialidad || 'General'})
              </option>
            ))}
        </select>

        {/* Leyenda de Colores */}
        <div className="ml-auto flex items-center gap-3 text-[11px] text-gray-500 hidden sm:flex">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Confirmada
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Pendiente
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-green-600" /> Atendida
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Cancelada
          </span>
        </div>
      </div>

      {/* Calendario FullCalendar */}
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {cargandoCitas ? (
          <div className="p-16 text-center text-gray-400">Cargando turnos en el calendario...</div>
        ) : (
          <div className="calendario-contenedor">
            <FullCalendar
              ref={calendarRef}
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, classicThemePlugin]}
              initialView="timeGridWeek"
              locale={esLocale}
              headerToolbar={{
                left: 'prev,next today',
                center: 'title',
                right: 'dayGridMonth,timeGridWeek,timeGridDay'
              }}
              allDaySlot={false}
              slotMinTime="08:00:00"
              slotMaxTime="18:30:00"
              slotDuration="00:30:00"
              expandRows={true}
              navLinks={true}
              selectable={true}
              selectMirror={true}
              dayMaxEvents={true}
              nowIndicator={true}
              events={eventos}
              dateClick={handleDateClick}
              eventClick={handleEventClick}
              eventDrop={handleEventDrop}
              height="auto"
              eventContent={(eventInfo) => {
                const cita = eventInfo.event.extendedProps?.cita as CitaResponse
                return (
                  <div className="p-1 text-[11px] leading-tight overflow-hidden text-white font-medium flex flex-col justify-between h-full">
                    <div className="font-bold truncate flex items-center justify-between gap-1">
                      <span>{eventInfo.timeText}</span>
                      {cita && (
                        <a
                          href={generarEnlaceGoogleCalendar(cita)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="bg-white/25 hover:bg-white text-white hover:text-blue-700 px-1 py-0.5 rounded text-[9px] font-bold shadow-xs transition-colors flex items-center gap-0.5"
                          title="Añadir directamente a Google Calendar (1 clic)"
                        >
                          <ExternalLink className="w-2.5 h-2.5" /> +GCal
                        </a>
                      )}
                    </div>
                    <div className="truncate font-semibold">{cita?.nombrePaciente}</div>
                    <div className="truncate text-white/80 text-[10px]">Dr(a). {cita?.nombreMedico}</div>
                  </div>
                )
              }}
            />
          </div>
        )}
      </div>

      {/* Modal de Confirmación de Reprogramación Drag & Drop */}
      {dropPending && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-blue-700">
              <Clock className="w-6 h-6 flex-shrink-0" />
              <h2 className="text-lg font-bold text-gray-800">Confirmar Reprogramación</h2>
            </div>
            <p className="text-sm text-gray-600">
              ¿Deseas mover la cita <strong>{dropPending.cita.codigoCita}</strong> de{' '}
              <strong>{dropPending.cita.nombrePaciente}</strong> con {dropPending.cita.nombreMedico}?
            </p>
            <div className="bg-blue-50 border border-blue-100 p-3 rounded-xl space-y-1 text-xs text-blue-900">
              <p>
                <strong>Horario anterior:</strong> {dropPending.horaAnterior}
              </p>
              <p>
                <strong>Nuevo horario:</strong>{' '}
                {new Date(dropPending.nuevaFechaHora).toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' })}
              </p>
              <p className="text-blue-700 font-semibold pt-1">
                ✓ Se actualizará la agenda médica y el Google Calendar sincronizado.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => {
                  dropPending.info.revert()
                  setDropPending(null)
                }}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  reprogramarMutation.mutate({
                    id: dropPending.cita.id,
                    nuevaFechaHoraInicio: dropPending.nuevaFechaHora,
                    motivo: 'Reprogramación interactiva vía arrastre en calendario'
                  })
                }}
                disabled={reprogramarMutation.isPending}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {reprogramarMutation.isPending ? 'Moviendo...' : 'Confirmar Reprogramación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalle de Cita */}
      {citaDetalle && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                  {citaDetalle.codigoCita}
                </span>
                <h2 className="text-lg font-bold text-gray-800 mt-1">Detalle del Turno Médico</h2>
              </div>
              <button onClick={() => setCitaDetalle(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-xs text-gray-400">Paciente</p>
                  <p className="font-semibold text-gray-800">{citaDetalle.nombrePaciente} (DNI: {citaDetalle.dniPaciente})</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Stethoscope className="w-4 h-4 text-blue-600 mt-0.5" />
                <div>
                  <p className="text-xs text-gray-400">Médico Especialista</p>
                  <p className="font-semibold text-gray-800">{citaDetalle.nombreMedico}</p>
                  <span className="text-xs text-blue-700 font-medium">{citaDetalle.especialidad}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-xs text-gray-400">Fecha y Hora</p>
                  <p className="font-semibold text-gray-800">
                    {new Date(citaDetalle.fechaHoraInicio).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                  <p className="text-xs text-gray-600">
                    {new Date(citaDetalle.fechaHoraInicio).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} a{' '}
                    {new Date(citaDetalle.fechaHoraFin).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                <p className="text-xs text-gray-400">Motivo de consulta</p>
                <p className="text-xs text-gray-700 mt-0.5 font-medium">{citaDetalle.motivo}</p>
              </div>

              {/* Acciones de Sincronización Externa Asistida (Sin Google Cloud) */}
              <div className="bg-gradient-to-br from-blue-50/80 to-indigo-50/40 p-3.5 rounded-xl border border-blue-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    <CalendarPlus className="w-4 h-4 text-blue-600" /> Sincronizar en tu Calendario
                  </span>
                  <span className="text-[10px] text-blue-600 font-semibold bg-blue-100/70 px-2 py-0.5 rounded-full">
                    1 Clic
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 leading-tight">
                  Abre esta cita con todos los datos precargados en Google Calendar o descárgala en formato .ics para cualquier calendario:
                </p>
                <div className="flex flex-col sm:flex-row gap-2 pt-0.5">
                  <a
                    href={generarEnlaceGoogleCalendar(citaDetalle)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 flex items-center justify-center gap-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 hover:border-blue-500 px-3 py-2 rounded-lg text-xs font-bold shadow-xs transition-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                    <span>Google Calendar</span>
                  </a>
                  <button
                    onClick={() => {
                      descargarArchivoIcs(citaDetalle)
                      toast.success('Archivo .ics descargado')
                    }}
                    className="flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 hover:border-gray-400 px-3 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all"
                    title="Compatible con Apple Calendar, iPhone, Android y Microsoft Outlook"
                  >
                    <Download className="w-3.5 h-3.5 text-gray-500" />
                    <span>Descargar .ics</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t">
              <button
                onClick={() => setCitaDetalle(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cita Recién Creada con opciones de Calendario */}
      {citaCreadaExito && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-800">¡Cita Médica Reservada con Éxito!</h2>
              <p className="text-xs text-gray-500 mt-1">
                Código: <strong className="font-mono text-blue-700">{citaCreadaExito.codigoCita}</strong>
              </p>
            </div>
            <div className="bg-blue-50/60 border border-blue-100 p-3.5 rounded-xl text-left text-xs space-y-1.5 text-gray-700">
              <p><strong>Especialidad:</strong> {citaCreadaExito.especialidad}</p>
              <p><strong>Médico:</strong> {citaCreadaExito.nombreMedico}</p>
              <p>
                <strong>Fecha y Hora:</strong>{' '}
                {new Date(citaCreadaExito.fechaHoraInicio).toLocaleString('es-ES', { dateStyle: 'full', timeStyle: 'short' })}
              </p>
            </div>
            <p className="text-xs text-gray-600">
              ¿Deseas agregar este turno a tu calendario personal para recibir recordatorios?
            </p>
            <div className="space-y-2 pt-1">
              <a
                href={generarEnlaceGoogleCalendar(citaCreadaExito)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setCitaCreadaExito(null)}
                className="w-full flex items-center justify-center gap-2 bg-blue-700 hover:bg-blue-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Abrir y Guardar en Google Calendar</span>
              </a>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    descargarArchivoIcs(citaCreadaExito)
                    toast.success('Archivo .ics descargado')
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 rounded-xl text-xs font-semibold transition-all"
                >
                  <Download className="w-3.5 h-3.5 text-gray-500" />
                  <span>Descargar .ics</span>
                </button>
                <button
                  onClick={() => setCitaCreadaExito(null)}
                  className="px-4 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-xl text-xs font-medium"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Agendar Cita (Preseleccionando Franja Horaria) */}
      {modalAgendar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-800">Agendar Cita en el Calendario</h2>
                <p className="text-xs text-gray-500">
                  {fechaSeleccionada && horaSeleccionada ? `Horario: ${fechaSeleccionada} a las ${horaSeleccionada}` : 'Selecciona los datos'}
                </p>
              </div>
              <button onClick={() => setModalAgendar(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Paso 0: Paciente */}
            {usuario?.rol !== 'ROLE_PACIENTE' ? (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Paciente</label>
                <select
                  value={pacienteSeleccionado}
                  onChange={e => setPacienteSeleccionado(e.target.value ? Number(e.target.value) : '')}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">-- Selecciona Paciente --</option>
                  {pacientes.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.nombreCompleto} (DNI: {p.dni})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Paciente</label>
                <input
                  type="text"
                  disabled
                  value={`${usuario?.nombreCompleto || 'Paciente'} (DNI: ${miPerfilPaciente?.dni || 'Registrado'})`}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-600 outline-none"
                />
              </div>
            )}

            {/* Paso 1: Especialidad */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Especialidad</label>
              <select
                value={especialidadSeleccionada}
                onChange={e => {
                  setEspecialidadSeleccionada(Number(e.target.value))
                  setMedicoSeleccionado('')
                }}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="">-- Selecciona Especialidad --</option>
                {especialidades.map(esp => (
                  <option key={esp.id} value={esp.id}>{esp.nombre}</option>
                ))}
              </select>
            </div>

            {/* Paso 2: Médico */}
            {especialidadSeleccionada && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Médico Especialista</label>
                <select
                  value={medicoSeleccionado}
                  onChange={e => setMedicoSeleccionado(Number(e.target.value))}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">-- Selecciona Médico --</option>
                  {medicos
                    .filter(m => m.especialidadId === Number(especialidadSeleccionada))
                    .map(med => (
                      <option key={med.id} value={med.id}>{med.nombreCompleto} (Consultorio: {med.consultorio || 'General'})</option>
                    ))}
                </select>
              </div>
            )}

            {/* Paso 3: Fecha */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Fecha de Consulta</label>
              <input
                type="date"
                min={hoyStr}
                value={fechaSeleccionada}
                onChange={e => setFechaSeleccionada(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            {/* Paso 4: Turnos disponibles */}
            {fechaSeleccionada && medicoSeleccionado ? (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Horarios Disponibles</label>
                {cargandoSlots ? (
                  <p className="text-xs text-gray-500">Consultando disponibilidad...</p>
                ) : slots.length === 0 ? (
                  <p className="text-xs text-amber-600 bg-amber-50 p-2 rounded">Sin disponibilidad para esta fecha.</p>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 max-h-32 overflow-y-auto p-1">
                    {slots.map((slot, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={!slot.disponible}
                        onClick={() => setHoraSeleccionada(slot.horaInicio.slice(0, 5))}
                        className={`px-2 py-1 rounded text-xs font-medium border text-center transition-all ${horaSeleccionada === slot.horaInicio.slice(0, 5)
                          ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                          : slot.disponible
                            ? 'bg-white hover:bg-blue-50 border-gray-200 text-gray-700'
                            : 'bg-gray-100 text-gray-400 border-gray-100 cursor-not-allowed line-through'
                          }`}
                      >
                        {slot.horaInicio.slice(0, 5)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Hora (HH:mm)</label>
                <input
                  type="time"
                  value={horaSeleccionada}
                  onChange={e => setHoraSeleccionada(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            )}

            {/* Motivo */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Consulta</label>
              <textarea
                value={motivoConsulta}
                onChange={e => setMotivoConsulta(e.target.value)}
                placeholder="Describe brevemente tus síntomas o motivo..."
                rows={2}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setModalAgendar(false)}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => agendarMutation.mutate()}
                disabled={
                  !medicoSeleccionado ||
                  !fechaSeleccionada ||
                  !horaSeleccionada ||
                  (usuario?.rol !== 'ROLE_PACIENTE' && !pacienteSeleccionado && pacientes.length > 0) ||
                  agendarMutation.isPending
                }
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {agendarMutation.isPending ? 'Confirmando...' : 'Confirmar Cita'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
