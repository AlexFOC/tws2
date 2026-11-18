import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { PacienteResponse } from '../types'
import { Search } from 'lucide-react'

export default function PacientesPage() {
  const [busqueda, setBusqueda] = useState('')

  const { data: pacientes = [], isLoading } = useQuery<PacienteResponse[]>({
    queryKey: ['pacientes'],
    queryFn: async () => {
      const { data } = await api.get('/pacientes')
      return data
    }
  })

  const filtrados = pacientes.filter(p =>
    p.nombreCompleto.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.dni.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.numeroHistorialClinico.toLowerCase().includes(busqueda.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Directorio de Pacientes</h1>
        <p className="text-sm text-gray-500">Historiales clínicos y pacientes registrados en el sistema</p>
      </div>

      <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
        <Search className="w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Buscar por nombre, DNI o número de historial clínico..."
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          className="w-full text-sm outline-none"
        />
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-500">Cargando pacientes...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-12 text-center text-gray-500">No hay pacientes registrados.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
              <tr>
                <th className="py-3 px-4">Historial Clínico</th>
                <th className="py-3 px-4">Nombre Completo</th>
                <th className="py-3 px-4">DNI</th>
                <th className="py-3 px-4">Contacto</th>
                <th className="py-3 px-4">Dirección</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtrados.map(p => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="py-3 px-4 font-mono font-bold text-blue-700">{p.numeroHistorialClinico}</td>
                  <td className="py-3 px-4 font-medium text-gray-800">{p.nombreCompleto}</td>
                  <td className="py-3 px-4 text-gray-600">{p.dni}</td>
                  <td className="py-3 px-4 text-gray-600">
                    <p>{p.email}</p>
                    {p.telefono && <p className="text-xs text-gray-400">{p.telefono}</p>}
                  </td>
                  <td className="py-3 px-4 text-gray-500">{p.direccion || 'No registrada'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
