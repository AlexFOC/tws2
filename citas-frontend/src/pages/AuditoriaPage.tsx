import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { AuditoriaCitaResponse } from '../types'
import { Shield, Search } from 'lucide-react'

export default function AuditoriaPage() {
  const [citaIdFiltro, setCitaIdFiltro] = useState('')

  // Últimas 2 semanas por defecto
  const hoy = new Date()
  const haceDosSemanas = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)

  const { data: registros = [], isLoading } = useQuery<AuditoriaCitaResponse[]>({
    queryKey: ['auditoria-eventos', citaIdFiltro],
    queryFn: async () => {
      if (citaIdFiltro) {
        const { data } = await api.get(`/auditoria/citas/${citaIdFiltro}`)
        return data
      }
      const inicio = haceDosSemanas.toISOString()
      const fin = hoy.toISOString()
      const { data } = await api.get(`/auditoria/citas/rango?inicio=${inicio}&fin=${fin}`)
      return data
    }
  })

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Shield className="w-6 h-6 text-blue-700" />
          <h1 className="text-2xl font-bold text-gray-800">Bitácora de Auditoría Forense</h1>
        </div>
        <p className="text-sm text-gray-500">Trazabilidad inmutable de todas las acciones y modificaciones sobre citas médicas</p>
      </div>

      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
        <Search className="w-4 h-4 text-gray-400" />
        <input
          type="number"
          placeholder="Filtrar por ID de Cita (dejar vacío para ver últimos eventos)..."
          value={citaIdFiltro}
          onChange={e => setCitaIdFiltro(e.target.value)}
          className="w-full text-sm outline-none"
        />
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500">Cargando bitácora de auditoría...</div>
        ) : registros.length === 0 ? (
          <div className="p-12 text-center text-gray-500">No se encontraron eventos de auditoría para el filtro seleccionado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4">Cita ID</th>
                  <th className="py-3 px-4">Evento</th>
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
                    <td className="py-3 px-4 font-bold text-blue-700">#{r.citaId}</td>
                    <td className="py-3 px-4 font-sans">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        r.tipoEvento === 'CREACION' ? 'bg-blue-100 text-blue-800' :
                        r.tipoEvento === 'ATENCION' ? 'bg-green-100 text-green-800' :
                        r.tipoEvento === 'CANCELACION' ? 'bg-red-100 text-red-800' :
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
                      <span className="font-bold text-gray-800">{r.estadoNuevo}</span>
                    </td>
                    <td className="py-3 px-4 font-sans text-gray-600 max-w-xs truncate" title={r.detalles || r.motivoCambio}>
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
