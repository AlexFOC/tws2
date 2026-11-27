import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { AuditoriaCitaResponse } from '../types'
import { Shield, Search, Filter, RefreshCw } from 'lucide-react'

export default function AuditoriaPage() {
  const [citaIdFiltro, setCitaIdFiltro] = useState('')
  const [tipoEventoFiltro, setTipoEventoFiltro] = useState('')
  const [usuarioFiltro, setUsuarioFiltro] = useState('')
  const [fechaInicio, setFechaInicio] = useState('')
  const [fechaFin, setFechaFin] = useState('')

  const { data: registros = [], isLoading, refetch } = useQuery<AuditoriaCitaResponse[]>({
    queryKey: ['auditoria-eventos', citaIdFiltro, tipoEventoFiltro, usuarioFiltro, fechaInicio, fechaFin],
    queryFn: async () => {
      const params: Record<string, string> = {}
      if (citaIdFiltro.trim()) params.citaId = citaIdFiltro.trim()
      if (tipoEventoFiltro.trim()) params.tipoEvento = tipoEventoFiltro.trim()
      if (usuarioFiltro.trim()) params.usuario = usuarioFiltro.trim()
      if (fechaInicio) params.inicio = new Date(fechaInicio).toISOString()
      if (fechaFin) params.fin = new Date(fechaFin + 'T23:59:59').toISOString()

      const { data } = await api.get('/auditoria/buscar', { params })
      return data
    }
  })

  const limpiarFiltros = () => {
    setCitaIdFiltro('')
    setTipoEventoFiltro('')
    setUsuarioFiltro('')
    setFechaInicio('')
    setFechaFin('')
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-blue-700" />
            <h1 className="text-2xl font-bold text-gray-800">Bitácora de Auditoría y Trazabilidad</h1>
          </div>
          <p className="text-sm text-gray-500">
            Registro forense inmutable de todas las acciones sobre citas médicas, usuarios, roles y accesos.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
        >
          <RefreshCw className="w-4 h-4 text-gray-500" /> Actualizar Eventos
        </button>
      </div>

      {/* Barra de Filtros Multidimensionales */}
      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-gray-100 text-xs font-semibold text-gray-600">
          <Filter className="w-3.5 h-3.5 text-blue-700" /> FILTROS DE CONTROL INTERNO
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Cita ID */}
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="number"
              placeholder="ID Cita (ej. 16)..."
              value={citaIdFiltro}
              onChange={e => setCitaIdFiltro(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500"
            />
          </div>

          {/* Tipo de Evento */}
          <div>
            <select
              value={tipoEventoFiltro}
              onChange={e => setTipoEventoFiltro(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500 bg-white"
            >
              <option value="">Todos los Eventos</option>
              <option value="CREACION">CREACION</option>
              <option value="REPROGRAMACION">REPROGRAMACION</option>
              <option value="ATENCION">ATENCION</option>
              <option value="CANCELACION">CANCELACION</option>
              <option value="CAMBIO_ESTADO">CAMBIO_ESTADO</option>
              <option value="REASIGNACION_MEDICO">REASIGNACION_MEDICO</option>
              <option value="ELIMINACION">ELIMINACION</option>
              <option value="MODIFICACION_USUARIO">MODIFICACION_USUARIO</option>
              <option value="RESET_PASSWORD">RESET_PASSWORD</option>
              <option value="BLOQUEO_ACCESO">BLOQUEO_ACCESO</option>
            </select>
          </div>

          {/* Usuario Responsable */}
          <div>
            <input
              type="text"
              placeholder="Usuario responsable (email)..."
              value={usuarioFiltro}
              onChange={e => setUsuarioFiltro(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500"
            />
          </div>

          {/* Fecha Inicio */}
          <div className="relative">
            <input
              type="date"
              value={fechaInicio}
              onChange={e => setFechaInicio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500"
              title="Fecha Inicio"
            />
          </div>

          {/* Fecha Fin */}
          <div className="flex gap-2">
            <input
              type="date"
              value={fechaFin}
              onChange={e => setFechaFin(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg outline-none focus:border-blue-500"
              title="Fecha Fin"
            />
            {(citaIdFiltro || tipoEventoFiltro || usuarioFiltro || fechaInicio || fechaFin) && (
              <button
                onClick={limpiarFiltros}
                className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 rounded border border-red-200"
                title="Limpiar filtros"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabla de Eventos de Auditoría */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500">Cargando bitácora de auditoría...</div>
        ) : registros.length === 0 ? (
          <div className="p-12 text-center text-gray-500">No se encontraron eventos de auditoría para los filtros aplicados.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4">Ref ID</th>
                  <th className="py-3 px-4">Tipo de Evento</th>
                  <th className="py-3 px-4">Usuario Responsable</th>
                  <th className="py-3 px-4">Transición</th>
                  <th className="py-3 px-4">Motivo / Detalles</th>
                  <th className="py-3 px-4">IP Origen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono text-xs">
                {registros.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 text-gray-700 whitespace-nowrap">
                      {new Date(r.fechaHora).toLocaleString('es-ES')}
                    </td>
                    <td className="py-3 px-4 font-bold text-blue-700">
                      {r.citaId > 0 ? `#${r.citaId}` : 'SISTEMA'}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        r.tipoEvento === 'CREACION' ? 'bg-blue-100 text-blue-800' :
                        r.tipoEvento === 'ATENCION' ? 'bg-green-100 text-green-800' :
                        r.tipoEvento === 'CANCELACION' ? 'bg-red-100 text-red-800' :
                        r.tipoEvento === 'ELIMINACION' ? 'bg-red-100 text-red-900 border border-red-300' :
                        r.tipoEvento === 'REASIGNACION_MEDICO' ? 'bg-purple-100 text-purple-800' :
                        r.tipoEvento === 'BLOQUEO_ACCESO' ? 'bg-orange-100 text-orange-800' :
                        'bg-yellow-100 text-yellow-800'
                      }`}>
                        {r.tipoEvento}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-sans text-gray-800 font-medium">
                      {r.usuarioResponsable}
                      <span className="block text-xs text-gray-400 font-mono">{r.rolUsuario}</span>
                    </td>
                    <td className="py-3 px-4">
                      {r.estadoAnterior && (
                        <span className="text-gray-500 line-through mr-1">{r.estadoAnterior}</span>
                      )}
                      <span className="font-bold text-gray-800">{r.estadoNuevo || '-'}</span>
                    </td>
                    <td className="py-3 px-4 font-sans text-gray-600 max-w-sm truncate" title={r.detalles || r.motivoCambio}>
                      {r.motivoCambio || r.detalles || '-'}
                    </td>
                    <td className="py-3 px-4 text-gray-400">{r.ipOrigen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
