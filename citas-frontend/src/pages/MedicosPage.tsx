import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { MedicoResponse, EspecialidadResponse } from '../types'
import { Stethoscope, Clock, MapPin, Search } from 'lucide-react'

export default function MedicosPage() {
  const [filtroEsp, setFiltroEsp] = useState<string>('TODAS')
  const [busqueda, setBusqueda] = useState('')

  const { data: especialidades = [] } = useQuery<EspecialidadResponse[]>({
    queryKey: ['especialidades'],
    queryFn: async () => {
      const { data } = await api.get('/especialidades')
      return data
    }
  })

  const { data: medicos = [], isLoading } = useQuery<MedicoResponse[]>({
    queryKey: ['medicos-catalogo'],
    queryFn: async () => {
      const { data } = await api.get('/medicos')
      return data
    }
  })

  const medicosFiltrados = medicos.filter(m => {
    const coincideEsp = filtroEsp === 'TODAS' || m.especialidadId.toString() === filtroEsp
    const coincideTexto = m.nombreCompleto.toLowerCase().includes(busqueda.toLowerCase()) ||
                          m.nombreEspecialidad.toLowerCase().includes(busqueda.toLowerCase()) ||
                          m.numeroColegiatura.toLowerCase().includes(busqueda.toLowerCase())
    return coincideEsp && coincideTexto
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Cuerpo Médico</h1>
        <p className="text-sm text-gray-500">Especialistas registrados en el centro médico</p>
      </div>

      {/* Barra de filtros */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Buscar por nombre, especialidad o colegiatura..."
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <select
          value={filtroEsp}
          onChange={e => setFiltroEsp(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
        >
          <option value="TODAS">Todas las Especialidades</option>
          {especialidades.map(esp => (
            <option key={esp.id} value={esp.id.toString()}>{esp.nombre}</option>
          ))}
        </select>
      </div>

      {/* Grid de Médicos */}
      {isLoading ? (
        <div className="p-12 text-center text-gray-500">Cargando médicos...</div>
      ) : medicosFiltrados.length === 0 ? (
        <div className="p-12 text-center text-gray-500 bg-white rounded-xl border">
          No se encontraron médicos con los filtros aplicados.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {medicosFiltrados.map(medico => (
            <div key={medico.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow space-y-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg">
                    {medico.nombreCompleto.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-800">{medico.nombreCompleto}</h3>
                    <span className="inline-block px-2 py-0.5 text-xs font-medium rounded-md bg-blue-50 text-blue-700">
                      {medico.nombreEspecialidad}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-xs text-gray-600 space-y-1.5 pt-2 border-t border-gray-50">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-3.5 h-3.5 text-gray-400" />
                  <span>Colegiatura: <strong className="font-mono text-gray-700">{medico.numeroColegiatura}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  <span>Consultorio: {medico.consultorio || 'No asignado'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  <span>Duración de turno: {medico.duracionCitaMinutos} minutos</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
