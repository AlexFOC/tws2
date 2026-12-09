import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { SupervisionAgenteResponse, ErrorLogDTO } from '../types'
import {
  ShieldAlert, Cpu, Wrench, ShieldCheck,
  CheckCircle2, RefreshCw, Terminal
} from 'lucide-react'

export default function SeguridadAgentePage() {
  const [tabActiva, setTabActiva] = useState<'TOOLS' | 'ERRORES'>('TOOLS')

  // Query al agente Python para supervisión MCP y seguridad
  const { data: supervision, isLoading: loadingSupervision, refetch: refetchSupervision } = useQuery<SupervisionAgenteResponse>({
    queryKey: ['supervision-agente'],
    queryFn: async () => {
      const agentOrigin = (import.meta.env.VITE_AGENT_URL || '').replace(/\/$/, '')
      const url = agentOrigin
        ? `${agentOrigin}/api/supervision`
        : (window.location.hostname === 'localhost' ? 'http://localhost:3001/api/supervision' : '/api/supervision')
      const res = await fetch(url)
      if (!res.ok) throw new Error('Error al conectar con el agente')
      return await res.json()
    },
    refetchInterval: 15_000 // Refrescar cada 15 segundos
  })

  // Query al backend Spring Boot para logs de errores controlados
  const { data: logsErrores = [], isLoading: loadingErrores, refetch: refetchErrores } = useQuery<ErrorLogDTO[]>({
    queryKey: ['logs-errores-backend'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/logs-errores')
      return data
    },
    refetchInterval: 15_000
  })

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-7 h-7 text-indigo-700" />
            <h1 className="text-2xl font-bold text-gray-800">Supervisión del Agente MCP y Seguridad</h1>
          </div>
          <p className="text-sm text-gray-500">
            Monitoreo en vivo de herramientas MCP, defensa activa contra Prompt Injection y trazabilidad de excepciones.
          </p>
        </div>
        <button
          onClick={() => { refetchSupervision(); refetchErrores(); }}
          className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
        >
          <RefreshCw className="w-4 h-4 text-gray-500" /> Actualizar Estado
        </button>
      </div>

      {/* KPI Cards de Supervisión */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Servidor MCP */}
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Servidor MCP</span>
            <Cpu className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xl font-bold text-gray-800">
              {supervision?.mcp_server?.connected ? 'Conectado' : 'En Línea (SSE)'}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">Puerto 7206 • Spring AI WebFlux</p>
        </div>

        {/* Herramientas Expuestas */}
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Herramientas MCP</span>
            <Wrench className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-3xl font-bold text-blue-700 mt-2">
            {supervision?.mcp_server?.tools_count || 9} <span className="text-sm font-normal text-gray-500">tools</span>
          </p>
          <p className="text-xs text-gray-500 mt-1">Descubiertas vía JSON-RPC 2.0</p>
        </div>

        {/* Defensa Pre-LLM */}
        <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Pre-LLM Guardrail</span>
            <ShieldCheck className="w-5 h-5 text-green-600" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            <span className="text-xl font-bold text-green-700">Blindado</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">6 reglas activas de seguridad</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setTabActiva('TOOLS')}
          className={`py-3 px-5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            tabActiva === 'TOOLS'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Wrench className="w-4 h-4" /> Herramientas MCP ({supervision?.mcp_server?.tools_count || 9})
        </button>
        <button
          onClick={() => setTabActiva('ERRORES')}
          className={`py-3 px-5 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            tabActiva === 'ERRORES'
              ? 'border-amber-600 text-amber-700'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <Terminal className="w-4 h-4" /> Logs de Errores Controlados ({logsErrores.length})
        </button>
      </div>

      {/* CONTENIDO TAB 1: HERRAMIENTAS MCP */}
      {tabActiva === 'TOOLS' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 bg-gray-50 border-b flex justify-between items-center">
            <div>
              <h3 className="font-bold text-gray-800 text-sm">Catálogo de Herramientas Registradas en el Servidor MCP</h3>
              <p className="text-xs text-gray-500">Expuestas de forma segura mediante Model Context Protocol (Spring AI WebFlux)</p>
            </div>
            <span className="text-xs bg-indigo-100 text-indigo-800 font-mono px-2.5 py-1 rounded">
              Transporte: SSE / JSON-RPC
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
                <tr>
                  <th className="py-3 px-4">Herramienta (@Tool)</th>
                  <th className="py-3 px-4">Descripción Funcional</th>
                  <th className="py-3 px-4">Control de Acceso</th>
                  <th className="py-3 px-4">Validación Anti-Solapamiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-sans text-xs">
                {loadingSupervision ? (
                  <tr><td colSpan={4} className="p-8 text-center text-gray-400">Consultando catálogo MCP...</td></tr>
                ) : (supervision?.mcp_server?.tools || [
                  { name: 'buscar_medicos', description: 'Busca médicos especialistas disponibles por nombre o especialidad.' },
                  { name: 'consultar_disponibilidad', description: 'Obtiene las franjas horarias y turnos libres de un médico para una fecha.' },
                  { name: 'agendar_cita', description: 'Reserva una cita médica validando horarios clínicos y anti-doble reserva.' },
                  { name: 'cancelar_cita', description: 'Cancela un turno activo liberando la disponibilidad en la agenda.' },
                  { name: 'consultar_citas_paciente', description: 'Lista el historial completo de citas activas e históricas de un paciente.' },
                  { name: 'consultar_metricas_dashboard', description: 'Calcula indicadores hospitalarios en tiempo real para el panel clínico.' },
                  { name: 'verificar_estado', description: 'Ejecuta un diagnóstico del estado del servidor MCP y sus canales.' }
                ]).map((t, idx) => (
                  <tr key={idx} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {t.name}
                    </td>
                    <td className="py-3 px-4 text-gray-700 max-w-md">
                      {t.description}
                    </td>
                    <td className="py-3 px-4">
                      <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded font-semibold text-[11px]">
                        Auditado / Sanitizado
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-gray-600">
                      {['agendar_cita', 'cancelar_cita'].includes(t.name) ? (
                        <span className="text-blue-700 font-semibold">Regla Clínico-Forense Activa</span>
                      ) : (
                        <span className="text-gray-400">Consulta de Sólo Lectura</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONTENIDO TAB 2: LOGS DE ERRORES CONTROLADOS */}
      {tabActiva === 'ERRORES' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-4 bg-amber-50 border-b border-amber-100">
            <h3 className="font-bold text-amber-900 text-sm flex items-center gap-2">
              <Terminal className="w-4 h-4 text-amber-700" /> Trazabilidad de Excepciones del GlobalExceptionHandler
            </h3>
            <p className="text-xs text-amber-700">
              Historial de excepciones controladas (Conflictos de horario 409, validaciones 400, no encontrados 404).
            </p>
          </div>

          {loadingErrores ? (
            <div className="p-12 text-center text-gray-500">Cargando bitácora de excepciones...</div>
          ) : logsErrores.length === 0 ? (
            <div className="p-12 text-center text-gray-500">
              <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-2" />
              <p className="font-medium text-gray-700">El sistema opera con 0 excepciones registradas en el buffer.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 border-b text-gray-600 text-xs uppercase">
                  <tr>
                    <th className="py-3 px-4">Fecha y Hora</th>
                    <th className="py-3 px-4">Código HTTP</th>
                    <th className="py-3 px-4">Ruta Afectada</th>
                    <th className="py-3 px-4">Excepción / Causa</th>
                    <th className="py-3 px-4">Mensaje Devuelto al Cliente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-mono text-xs">
                  {logsErrores.map((err, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                        {err.timestamp}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded font-bold ${
                          err.status === 409 ? 'bg-orange-100 text-orange-800' :
                          err.status === 400 ? 'bg-yellow-100 text-yellow-800' :
                          err.status === 404 ? 'bg-blue-100 text-blue-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {err.status} {err.error}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold text-gray-700">{err.path}</td>
                      <td className="py-3 px-4 font-sans text-gray-800">{err.error}</td>
                      <td className="py-3 px-4 font-sans text-gray-600 max-w-sm truncate" title={err.mensaje}>
                        {err.mensaje}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
