import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import type { CitaResponse, MedicoResponse, EspecialidadResponse, SlotDisponibleResponse, EstadoCita, PacienteResponse } from '../types'
import { Calendar, Plus, X, AlertCircle, Clock, CalendarClock, ArrowRightLeft, Trash2, Download, ExternalLink } from 'lucide-react'
import { generarEnlaceGoogleCalendar, descargarArchivoIcs, descargarAgendaCompletaIcs } from '../utils/calendarUtils'
import toast from 'react-hot-toast'

export default function CitasPage() {
  const { usuario } = useAuth()
  const queryClient = useQueryClient()

  const [filtroEstado, setFiltroEstado] = useState<string>('TODAS')
  const [modalAgendar, setModalAgendar] = useState(false)
  const [modalCancelar, setModalCancelar] = useState<CitaResponse | null>(null)
  const [motivoCancelacion, setMotivoCancelacion] = useState('')

  // Modales Administrativos
  const [modalReprogramar, setModalReprogramar] = useState<CitaResponse | null>(null)
  const [nuevaFechaReprogramar, setNuevaFechaReprogramar] = useState('')
  const [nuevaHoraReprogramar, setNuevaHoraReprogramar] = useState('')
  const [motivoReprogramar, setMotivoReprogramar] = useState('Reprogramación solicitada por administración')

  const [modalReasignar, setModalReasignar] = useState<CitaResponse | null>(null)
  const [nuevoMedicoIdReasignar, setNuevoMedicoIdReasignar] = useState<number | ''>('')
  const [motivoReasignar, setMotivoReasignar] = useState('Reasignación por resolución de conflicto de horario')

  const [modalEliminar, setModalEliminar] = useState<CitaResponse | null>(null)
  const [motivoEliminar, setMotivoEliminar] = useState('Eliminación administrativa por resolución de conflicto')

  // Form agendar cita
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<number | ''>('')
  const [especialidadSeleccionada, setEspecialidadSeleccionada] = useState<number | ''>('')
  const [medicoSeleccionado, setMedicoSeleccionado] = useState<number | ''>('')
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>('')
  const [horaSeleccionada, setHoraSeleccionada] = useState<string>('')
  const [motivoConsulta, setMotivoConsulta] = useState<string>('')

  // Consultas
  const { data: citas = [], isLoading } = useQuery<CitaResponse[]>({
    queryKey: ['citas', filtroEstado],
    queryFn: async () => {
      const url = filtroEstado !== 'TODAS' ? `/citas?estado=${filtroEstado}` : '/citas'
      const { data } = await api.get(url)
      return data
    }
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

  // Lista de pacientes (si es ADMIN, RECEPCIONISTA o MEDICO)
  const { data: pacientes = [] } = useQuery<PacienteResponse[]>({
    queryKey: ['pacientes-todos'],
    queryFn: async () => {
      const { data } = await api.get('/pacientes')
      return data
    },
    enabled: modalAgendar && usuario?.rol !== 'ROLE_PACIENTE'
  })

  const { data: especialidades = [] } = useQuery<EspecialidadResponse[]>({
    queryKey: ['especialidades-activas'],
    queryFn: async () => {
      const { data } = await api.get('/especialidades?soloActivas=true')
      return data
    },
    enabled: modalAgendar
  })

  const { data: medicos = [] } = useQuery<MedicoResponse[]>({
    queryKey: ['medicos-esp', especialidadSeleccionada],
    queryFn: async () => {
      const { data } = await api.get(`/medicos/especialidad/${especialidadSeleccionada}`)
      return data
    },
    enabled: !!especialidadSeleccionada
  })

  // Todos los médicos para reasignación
  const { data: todosMedicos = [] } = useQuery<MedicoResponse[]>({
    queryKey: ['todos-medicos-admin'],
    queryFn: async () => {
      const { data } = await api.get('/medicos')
      return data
    },
    enabled: usuario?.rol === 'ROLE_ADMIN'
  })

  const { data: slots = [], isLoading: cargandoSlots } = useQuery<SlotDisponibleResponse[]>({
    queryKey: ['slots', medicoSeleccionado, fechaSeleccionada],
    queryFn: async () => {
      const { data } = await api.get(`/medicos/${medicoSeleccionado}/disponibilidad?fecha=${fechaSeleccionada}`)
      return data
    },
    enabled: !!medicoSeleccionado && !!fechaSeleccionada
  })

  // Mutación para agendar
  const agendarMutation = useMutation({
    mutationFn: async () => {
      if (!medicoSeleccionado || !fechaSeleccionada || !horaSeleccionada) {
        throw new Error('Completa todos los campos obligatorios')
      }

      // Normalizar hora para formato ISO YYYY-MM-DDTHH:mm:ss sin duplicar segundos
      const horaLimpia = horaSeleccionada.slice(0, 5)
      const fechaHoraInicio = `${fechaSeleccionada}T${horaLimpia}:00`

      // Determinar ID del paciente
      let targetPacienteId: number | null = null
      if (usuario?.rol === 'ROLE_PACIENTE') {
        targetPacienteId = miPerfilPaciente?.id || usuario?.id || 1
      } else {
        targetPacienteId = pacienteSeleccionado ? Number(pacienteSeleccionado) : (pacientes[0]?.id || 1)
      }

      return api.post('/citas', {
        pacienteId: targetPacienteId,
        medicoId: Number(medicoSeleccionado),
        fechaHoraInicio,
        motivo: motivoConsulta
      })
    },
    onSuccess: () => {
      toast.success('¡Cita agendada exitosamente!')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalAgendar(false)
      resetForm()
    },
    onError: (err: any) => {
      const detalles = err.response?.data?.errores?.map((e: any) => e.mensaje).join('. ')
      const msg = detalles || err.response?.data?.mensaje || err.message || 'Error al agendar cita'
      toast.error(msg)
    }
  })

  // Mutaciones Administrativas
  const cambiarEstadoMutation = useMutation({
    mutationFn: async ({ id, nuevoEstado, motivo }: { id: number; nuevoEstado: EstadoCita; motivo?: string }) => {
      return api.patch(`/citas/${id}/estado`, { nuevoEstado, motivo: motivo || 'Cambio de estado administrativo' })
    },
    onSuccess: () => {
      toast.success('Estado de cita actualizado')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al cambiar estado')
    }
  })

  const reprogramarMutation = useMutation({
    mutationFn: async ({ id, nuevaFechaHoraInicio, motivo }: { id: number; nuevaFechaHoraInicio: string; motivo: string }) => {
      return api.post(`/citas/${id}/reprogramar`, { nuevaFechaHoraInicio, motivo })
    },
    onSuccess: () => {
      toast.success('Cita reprogramada exitosamente')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalReprogramar(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al reprogramar cita')
    }
  })

  const reasignarMutation = useMutation({
    mutationFn: async ({ id, nuevoMedicoId, motivo }: { id: number; nuevoMedicoId: number; motivo: string }) => {
      return api.post(`/citas/${id}/reasignar`, { nuevoMedicoId, motivo })
    },
    onSuccess: () => {
      toast.success('Médico reasignado y agenda actualizada')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalReasignar(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al reasignar médico')
    }
  })

  const eliminarMutation = useMutation({
    mutationFn: async ({ id, motivo }: { id: number; motivo?: string }) => {
      return api.delete(`/citas/${id}?motivo=${encodeURIComponent(motivo || 'Eliminación administrativa')}`)
    },
    onSuccess: () => {
      toast.success('Registro de cita eliminado')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalEliminar(null)
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.mensaje || 'Error al eliminar cita')
    }
  })

  // Mutación para cancelar
  const cancelarMutation = useMutation({
    mutationFn: async () => {
      if (!modalCancelar) return
      return api.post(`/citas/${modalCancelar.id}/cancelar`, {
        motivoCancelacion
      })
    },
    onSuccess: () => {
      toast.success('Cita cancelada con éxito')
      queryClient.invalidateQueries({ queryKey: ['citas'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-resumen'] })
      setModalCancelar(null)
      setMotivoCancelacion('')
    },
    onError: (err: any) => {
      const detalles = err.response?.data?.errores?.map((e: any) => e.mensaje).join('. ')
      const msg = detalles || err.response?.data?.mensaje || err.message || 'Error al cancelar cita'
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

  const getEstadoBadge = (estado: EstadoCita) => {
    switch (estado) {
      case 'CONFIRMADA':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">Confirmada</span>
      case 'ATENDIDA':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">Atendida</span>
      case 'CANCELADA':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">Cancelada</span>
      case 'NO_ASISTIO':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">No Asistió</span>
      default:
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-800">Pendiente</span>
    }
  }

  // Fecha mínima: hoy
  const hoyStr = new Date().toISOString().split('T')[0]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Gestión de Citas Médicas</h1>
          <p className="text-sm text-gray-500">Consulta, agenda y gestiona los turnos del centro médico</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              if (citas.length === 0) {
                toast.error('No hay citas registradas para exportar')
                return
              }
              descargarAgendaCompletaIcs(citas, `agenda-citas-${new Date().toISOString().slice(0, 10)}.ics`)
              toast.success(`¡Agenda de ${citas.length} citas descargada en formato .ics!`)
            }}
            className="inline-flex items-center gap-1.5 bg-white border border-gray-300 hover:border-blue-500 hover:bg-blue-50/50 text-gray-700 hover:text-blue-700 font-semibold px-3 py-2 rounded-lg shadow-xs transition-colors text-xs"
            title="Descargar agenda completa en archivo .ics para Google Calendar, Apple Calendar o Outlook"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" /> Exportar Agenda (.ics)
          </button>
          <button
            onClick={() => setModalAgendar(true)}
            className="inline-flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white font-medium px-3.5 py-2 rounded-lg shadow-sm transition-colors text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" /> Agendar Nueva Cita
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 border-b border-gray-200 pb-2 overflow-x-auto text-sm">
        {['TODAS', 'CONFIRMADA', 'PENDIENTE', 'ATENDIDA', 'CANCELADA'].map(estado => (
          <button
            key={estado}
            onClick={() => setFiltroEstado(estado)}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              filtroEstado === estado
                ? 'bg-blue-700 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {estado === 'TODAS' ? 'Todas' : estado.charAt(0) + estado.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Tabla de Citas */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500">Cargando citas...</div>
        ) : citas.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <Calendar className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p className="font-medium text-gray-700">No hay citas registradas</p>
            <p className="text-xs text-gray-400 mt-1">Utiliza el botón 'Agendar Nueva Cita' para programar una</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-100 text-gray-600 uppercase text-xs">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4">Paciente</th>
                  <th className="py-3 px-4">Médico / Especialidad</th>
                  <th className="py-3 px-4">Motivo</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {citas.map(cita => (
                  <tr key={cita.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700">{cita.codigoCita}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 text-gray-800">
                        <Clock className="w-3.5 h-3.5 text-gray-400" />
                        <span>{new Date(cita.fechaHoraInicio).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        <span className="font-semibold">{new Date(cita.fechaHoraInicio).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-gray-800">{cita.nombrePaciente}</p>
                      <p className="text-xs text-gray-400">DNI: {cita.dniPaciente}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-gray-800">{cita.nombreMedico}</p>
                      <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded">{cita.especialidad}</span>
                    </td>
                    <td className="py-3 px-4 max-w-xs truncate text-gray-600" title={cita.motivo}>{cita.motivo}</td>
                    <td className="py-3 px-4">
                      {usuario?.rol === 'ROLE_ADMIN' ? (
                        <select
                          value={cita.estado}
                          onChange={(e) => cambiarEstadoMutation.mutate({ id: cita.id, nuevoEstado: e.target.value as EstadoCita })}
                          className="text-xs font-semibold rounded-md border border-gray-300 px-2 py-1 bg-white shadow-xs focus:ring-1 focus:ring-blue-500 cursor-pointer"
                        >
                          <option value="CONFIRMADA">Confirmada</option>
                          <option value="PENDIENTE">Pendiente</option>
                          <option value="ATENDIDA">Atendida</option>
                          <option value="CANCELADA">Cancelada</option>
                          <option value="NO_ASISTIO">No Asistió</option>
                        </select>
                      ) : (
                        getEstadoBadge(cita.estado)
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Sincronización Google Calendar (1 clic) */}
                        <a
                          href={generarEnlaceGoogleCalendar(cita)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Añadir a Google Calendar (1 clic, abre pestaña pre-llenada)"
                          className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        {/* Descargar .ics universal */}
                        <button
                          onClick={() => {
                            descargarArchivoIcs(cita)
                            toast.success(`Cita ${cita.codigoCita} descargada en .ics`)
                          }}
                          title="Descargar archivo .ics (Apple, Outlook, Android)"
                          className="p-1 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        {usuario?.rol === 'ROLE_ADMIN' ? (
                          <>
                            <button
                              onClick={() => {
                                setModalReprogramar(cita)
                                setNuevaFechaReprogramar(cita.fechaHoraInicio.split('T')[0] || '')
                                setNuevaHoraReprogramar(cita.fechaHoraInicio.split('T')[1]?.substring(0, 5) || '09:00')
                              }}
                              title="Reprogramar Turno"
                              className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                            >
                              <CalendarClock className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setModalReasignar(cita)
                                setNuevoMedicoIdReasignar(cita.medicoId)
                              }}
                              title="Resolver Conflicto / Reasignar Médico"
                              className="p-1 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded"
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                            </button>
                            {cita.estado !== 'CANCELADA' && (
                              <button
                                onClick={() => setModalCancelar(cita)}
                                title="Cancelar Cita"
                                className="px-2 py-1 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded text-xs font-semibold"
                              >
                                Cancelar
                              </button>
                            )}
                            <button
                              onClick={() => setModalEliminar(cita)}
                              title="Eliminar Registro"
                              className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          cita.estado !== 'CANCELADA' && cita.estado !== 'ATENDIDA' && (
                            <button
                              onClick={() => setModalCancelar(cita)}
                              className="text-red-600 hover:text-red-800 text-xs font-semibold hover:underline"
                            >
                              Cancelar
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Agendar */}
      {modalAgendar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="text-lg font-bold text-gray-800">Agendar Cita Médica</h2>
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
                  setHoraSeleccionada('')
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
                  onChange={e => {
                    setMedicoSeleccionado(Number(e.target.value))
                    setHoraSeleccionada('')
                  }}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                >
                  <option value="">-- Selecciona Médico --</option>
                  {medicos.map(med => (
                    <option key={med.id} value={med.id}>{med.nombreCompleto} (Consultorio: {med.consultorio || 'General'})</option>
                  ))}
                </select>
              </div>
            )}

            {/* Paso 3: Fecha */}
            {medicoSeleccionado && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Fecha de Consulta</label>
                <input
                  type="date"
                  min={hoyStr}
                  value={fechaSeleccionada}
                  onChange={e => {
                    setFechaSeleccionada(e.target.value)
                    setHoraSeleccionada('')
                  }}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            )}

            {/* Paso 4: Turnos disponibles */}
            {fechaSeleccionada && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Horarios Disponibles</label>
                {cargandoSlots ? (
                  <p className="text-xs text-gray-500">Consultando disponibilidad del médico...</p>
                ) : slots.length === 0 ? (
                  <p className="text-xs text-amber-600 bg-amber-50 p-2 rounded">El médico no tiene disponibilidad en esta fecha. Selecciona otro día.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1">
                    {slots.map((slot, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={!slot.disponible}
                        onClick={() => setHoraSeleccionada(slot.horaInicio)}
                        className={`px-2 py-1.5 rounded text-xs font-medium border text-center transition-all ${
                          horaSeleccionada === slot.horaInicio
                            ? 'bg-blue-700 text-white border-blue-700'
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
            )}

            {/* Paso 5: Motivo */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Consulta</label>
              <textarea
                value={motivoConsulta}
                onChange={e => setMotivoConsulta(e.target.value)}
                placeholder="Describe brevemente tus síntomas o motivo de la visita médica..."
                rows={3}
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
                  !motivoConsulta ||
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

      {/* Modal Cancelar */}
      {modalCancelar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle className="w-6 h-6 flex-shrink-0" />
              <h2 className="text-lg font-bold text-gray-800">Cancelar Cita Médica</h2>
            </div>
            <p className="text-sm text-gray-600">
              ¿Seguro que deseas cancelar la cita <strong>{modalCancelar.codigoCita}</strong> con {modalCancelar.nombreMedico}?
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Cancelación</label>
              <textarea
                value={motivoCancelacion}
                onChange={e => setMotivoCancelacion(e.target.value)}
                placeholder="Indica el motivo de la cancelación (mínimo 3 caracteres)..."
                rows={3}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 outline-none"
              />
              <p className="text-xs text-gray-400 mt-1">Mínimo 3 caracteres ({motivoCancelacion.trim().length}/500)</p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setModalCancelar(null)}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Volver
              </button>
              <button
                onClick={() => cancelarMutation.mutate()}
                disabled={motivoCancelacion.trim().length < 3 || cancelarMutation.isPending}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {cancelarMutation.isPending ? 'Cancelando...' : 'Confirmar Cancelación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reprogramar (Admin) */}
      {modalReprogramar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <div className="flex items-center gap-2 text-blue-700 font-bold">
                <CalendarClock className="w-5 h-5" />
                <span>Reprogramar Cita {modalReprogramar.codigoCita}</span>
              </div>
              <button onClick={() => setModalReprogramar(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Paciente: <strong>{modalReprogramar.nombrePaciente}</strong> | Médico: <strong>{modalReprogramar.nombreMedico}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nueva Fecha</label>
              <input
                type="date"
                min={hoyStr}
                value={nuevaFechaReprogramar}
                onChange={e => setNuevaFechaReprogramar(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nueva Hora (HH:mm)</label>
              <input
                type="time"
                value={nuevaHoraReprogramar}
                onChange={e => setNuevaHoraReprogramar(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Reprogramación</label>
              <textarea
                value={motivoReprogramar}
                onChange={e => setMotivoReprogramar(e.target.value)}
                rows={2}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setModalReprogramar(null)}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Cerrar
              </button>
              <button
                onClick={() => {
                  if (!nuevaFechaReprogramar || !nuevaHoraReprogramar) {
                    toast.error('Selecciona fecha y hora válidas')
                    return
                  }
                  reprogramarMutation.mutate({
                    id: modalReprogramar.id,
                    nuevaFechaHoraInicio: `${nuevaFechaReprogramar}T${nuevaHoraReprogramar.length === 5 ? nuevaHoraReprogramar + ':00' : nuevaHoraReprogramar}`,
                    motivo: motivoReprogramar
                  })
                }}
                disabled={reprogramarMutation.isPending}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {reprogramarMutation.isPending ? 'Guardando...' : 'Confirmar Reprogramación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reasignar Médico (Admin) */}
      {modalReasignar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <div className="flex items-center gap-2 text-purple-700 font-bold">
                <ArrowRightLeft className="w-5 h-5" />
                <span>Reasignar Médico / Resolver Conflicto</span>
              </div>
              <button onClick={() => setModalReasignar(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-600">
              Cita: <strong>{modalReasignar.codigoCita}</strong> ({modalReasignar.nombrePaciente})<br />
              Médico actual: <span className="font-semibold text-gray-700">{modalReasignar.nombreMedico} ({modalReasignar.especialidad})</span>
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nuevo Médico Reasignado</label>
              <select
                value={nuevoMedicoIdReasignar}
                onChange={e => setNuevoMedicoIdReasignar(e.target.value ? Number(e.target.value) : '')}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              >
                <option value="">-- Selecciona Nuevo Médico --</option>
                {todosMedicos.map(med => (
                  <option key={med.id} value={med.id}>
                    {med.nombreCompleto} - {med.nombreEspecialidad || 'General'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Reasignación</label>
              <textarea
                value={motivoReasignar}
                onChange={e => setMotivoReasignar(e.target.value)}
                rows={2}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setModalReasignar(null)}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Cerrar
              </button>
              <button
                onClick={() => {
                  if (!nuevoMedicoIdReasignar) {
                    toast.error('Selecciona el nuevo médico')
                    return
                  }
                  reasignarMutation.mutate({
                    id: modalReasignar.id,
                    nuevoMedicoId: Number(nuevoMedicoIdReasignar),
                    motivo: motivoReasignar
                  })
                }}
                disabled={!nuevoMedicoIdReasignar || reasignarMutation.isPending}
                className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {reasignarMutation.isPending ? 'Reasignando...' : 'Confirmar Reasignación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Eliminar Cita (Admin) */}
      {modalEliminar && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle className="w-6 h-6 flex-shrink-0" />
              <h2 className="text-lg font-bold text-gray-800">Eliminar Cita Médica</h2>
            </div>
            <p className="text-sm text-gray-600">
              ¿Estás seguro de que deseas eliminar permanentemente la cita <strong>{modalEliminar.codigoCita}</strong> de {modalEliminar.nombrePaciente}?
            </p>
            <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
              Esta acción eliminará el registro de la cita del sistema. Esta operación quedará registrada en la bitácora de auditoría forense con tu usuario administrativo.
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Motivo de Eliminación</label>
              <textarea
                value={motivoEliminar}
                onChange={e => setMotivoEliminar(e.target.value)}
                rows={2}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                onClick={() => setModalEliminar(null)}
                className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => eliminarMutation.mutate({ id: modalEliminar.id, motivo: motivoEliminar })}
                disabled={eliminarMutation.isPending}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {eliminarMutation.isPending ? 'Eliminando...' : 'Eliminar Cita'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
