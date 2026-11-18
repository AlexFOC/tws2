import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import type { CitaResponse, MedicoResponse, EspecialidadResponse, SlotDisponibleResponse, EstadoCita } from '../types'
import { Calendar, Plus, X, AlertCircle, Clock } from 'lucide-react'
import toast from 'react-hot-toast'

export default function CitasPage() {
  const { usuario } = useAuth()
  const queryClient = useQueryClient()

  const [filtroEstado, setFiltroEstado] = useState<string>('TODAS')
  const [modalAgendar, setModalAgendar] = useState(false)
  const [modalCancelar, setModalCancelar] = useState<CitaResponse | null>(null)
  const [motivoCancelacion, setMotivoCancelacion] = useState('')

  // Form agendar cita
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
      const fechaHoraInicio = `${fechaSeleccionada}T${horaSeleccionada}:00`
      // Usar paciente del usuario logueado o 1 por defecto
      const pacienteId = usuario?.id || 1
      return api.post('/citas', {
        pacienteId,
        medicoId: medicoSeleccionado,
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
      const msg = err.response?.data?.mensaje || err.message || 'Error al agendar cita'
      toast.error(msg)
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
      const msg = err.response?.data?.mensaje || 'Error al cancelar cita'
      toast.error(msg)
    }
  })

  const resetForm = () => {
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
        <button
          onClick={() => setModalAgendar(true)}
          className="inline-flex items-center gap-2 bg-blue-700 hover:bg-blue-800 text-white font-medium px-4 py-2.5 rounded-lg shadow-sm transition-colors text-sm"
        >
          <Plus className="w-4 h-4" /> Agendar Nueva Cita
        </button>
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
                    <td className="py-3 px-4">{getEstadoBadge(cita.estado)}</td>
                    <td className="py-3 px-4 text-right">
                      {cita.estado !== 'CANCELADA' && cita.estado !== 'ATENDIDA' && (
                        <button
                          onClick={() => setModalCancelar(cita)}
                          className="text-red-600 hover:text-red-800 text-xs font-semibold hover:underline"
                        >
                          Cancelar
                        </button>
                      )}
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
                disabled={!medicoSeleccionado || !fechaSeleccionada || !horaSeleccionada || !motivoConsulta || agendarMutation.isPending}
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
                placeholder="Indica el motivo de la cancelación..."
                rows={3}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 outline-none"
              />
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
                disabled={!motivoCancelacion || cancelarMutation.isPending}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm disabled:opacity-50"
              >
                {cancelarMutation.isPending ? 'Cancelando...' : 'Confirmar Cancelación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
