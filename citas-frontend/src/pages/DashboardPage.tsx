import { useQuery } from '@tanstack/react-query'
import api from '../lib/api'
import type { ResumenDashboardResponse } from '../types'
import {
  Calendar, Users, Stethoscope, TrendingUp, TrendingDown,
  Activity, Clock, Award
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid, Legend
} from 'recharts'

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']

function KpiCard({ title, value, subtitle, icon: Icon, color }: {
  title: string; value: number | string; subtitle?: string;
  icon: React.ElementType; color: string
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">{title}</p>
          <p className={`text-3xl font-bold mt-1 ${color}`}>{value}</p>
          {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
        </div>
        <div className={`p-3 rounded-lg ${color.replace('text', 'bg').replace('600', '100').replace('500', '100')}`}>
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { data, isLoading, isError } = useQuery<ResumenDashboardResponse>({
    queryKey: ['dashboard-resumen'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/resumen')
      return data
    },
    refetchInterval: 60_000, // Auto-refresh cada minuto
  })

  if (isLoading) return (
    <div className="flex items-center justify-center min-h-96">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700 mx-auto mb-4" />
        <p className="text-gray-500">Cargando dashboard...</p>
      </div>
    </div>
  )

  if (isError || !data) return (
    <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg">
      Error al cargar el dashboard. Intenta recargar la página.
    </div>
  )

  const { kpis, citasPorEspecialidad, topMedicos, citasUltimosMeses, horasPico } = data

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Dashboard Administrativo</h1>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Citas Hoy" value={kpis.citasHoy} subtitle={`${kpis.citasPendientesHoy} pendientes`} icon={Calendar} color="text-blue-600" />
        <KpiCard title="Atendidas Hoy" value={kpis.citasAtendidas} subtitle="del día actual" icon={Activity} color="text-green-600" />
        <KpiCard title="Médicos Activos" value={kpis.totalMedicosActivos} icon={Stethoscope} color="text-purple-600" />
        <KpiCard title="Pacientes Activos" value={kpis.totalPacientesActivos} icon={Users} color="text-cyan-600" />
        <KpiCard title="Citas este Mes" value={kpis.citasMes} icon={Calendar} color="text-blue-600" />
        <KpiCard title="Tasa de Ocupación" value={`${kpis.tasaOcupacion}%`} subtitle="Atendidas vs programadas" icon={TrendingUp} color="text-green-600" />
        <KpiCard title="Tasa de Cancelación" value={`${kpis.tasaCancelacion}%`} subtitle="Del mes actual" icon={TrendingDown} color="text-red-500" />
        <KpiCard title="Total Citas" value={kpis.totalCitas} subtitle="Histórico" icon={Award} color="text-amber-600" />
      </div>

      {/* Gráficos fila 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tendencia diaria - Líneas */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-base font-semibold text-gray-700 mb-4">Tendencia de Citas (Últimos 30 días)</h2>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={citasUltimosMeses}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="fecha" tick={{ fontSize: 11 }} tickFormatter={v => v.slice(5)} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="totalCitas" stroke="#3b82f6" name="Total" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="citasAtendidas" stroke="#10b981" name="Atendidas" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="citasCanceladas" stroke="#ef4444" name="Canceladas" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Distribución por especialidad - Dona */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h2 className="text-base font-semibold text-gray-700 mb-4">Citas por Especialidad</h2>
          <div className="flex items-center gap-4">
            <ResponsiveContainer width="55%" height={220}>
              <PieChart>
                <Pie data={citasPorEspecialidad} dataKey="totalCitas" nameKey="nombreEspecialidad"
                  cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={3}>
                  {citasPorEspecialidad.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => [`${v} citas`]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {citasPorEspecialidad.slice(0, 6).map((e, i) => (
                <div key={e.especialidadId} className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="text-xs text-gray-600 truncate">{e.nombreEspecialidad}</span>
                  <span className="text-xs font-medium text-gray-800 ml-auto">{e.totalCitas}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Gráficos fila 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Horas pico - Barras */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-700">Horas de Mayor Demanda</h2>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={horasPico}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="franjaHoraria" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="totalCitas" fill="#3b82f6" name="Citas" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Top médicos - Tabla */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-700">Top Médicos por Citas</h2>
          </div>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left text-xs text-gray-500 font-medium pb-2">Médico</th>
                  <th className="text-right text-xs text-gray-500 font-medium pb-2">Total</th>
                  <th className="text-right text-xs text-gray-500 font-medium pb-2">Asistencia</th>
                </tr>
              </thead>
              <tbody>
                {topMedicos.slice(0, 7).map((m, i) => (
                  <tr key={m.medicoId} className="border-b border-gray-50">
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-xs flex items-center justify-center font-bold">{i + 1}</span>
                        <div>
                          <p className="font-medium text-gray-800 leading-tight">{m.nombreMedico}</p>
                          <p className="text-xs text-gray-400">{m.especialidad}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-right font-semibold text-gray-700">{m.totalCitas}</td>
                    <td className="text-right">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${m.tasaAsistencia >= 70 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                        {m.tasaAsistencia}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Estado Operativo del Backend (Spring Boot Actuator & Health) */}
      {data.estadoOperativo && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
                Estado Operativo del Backend & Actuator
              </h2>
              <p className="text-xs text-gray-400">Telemetría en tiempo real de la máquina virtual (JVM), base de datos y microservicios</p>
            </div>
            <span className="text-xs bg-green-100 text-green-800 font-semibold px-2.5 py-1 rounded-full w-fit">
              {data.estadoOperativo.estadoGeneral}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div className="p-3 bg-gray-50 rounded-lg">
              <span className="text-xs text-gray-400 font-medium">Base de Datos</span>
              <p className="font-semibold text-gray-800 mt-0.5">{data.estadoOperativo.baseDatosMotor}</p>
              <span className="text-xs text-green-600 font-medium">{data.estadoOperativo.baseDatosEstado}</span>
            </div>

            <div className="p-3 bg-gray-50 rounded-lg">
              <span className="text-xs text-gray-400 font-medium">Memoria JVM (Heap)</span>
              <p className="font-semibold text-gray-800 mt-0.5">
                {data.estadoOperativo.memoriaJvmUsadaMb} MB / {data.estadoOperativo.memoriaJvmMaxMb} MB
              </p>
              <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1.5">
                <div
                  className="bg-blue-600 h-1.5 rounded-full"
                  style={{ width: `${Math.min(100, data.estadoOperativo.porcentajeMemoriaUsada)}%` }}
                />
              </div>
              <span className="text-[11px] text-gray-500">{data.estadoOperativo.porcentajeMemoriaUsada}% en uso</span>
            </div>

            <div className="p-3 bg-gray-50 rounded-lg">
              <span className="text-xs text-gray-400 font-medium">Tiempo en Línea (Uptime)</span>
              <p className="font-semibold text-gray-800 mt-0.5">{data.estadoOperativo.tiempoActivoFormateado}</p>
              <span className="text-xs text-gray-500 font-mono">{data.estadoOperativo.hilosJvmActivos} hilos activos</span>
            </div>

            <div className="p-3 bg-gray-50 rounded-lg">
              <span className="text-xs text-gray-400 font-medium">Entorno de Ejecución</span>
              <p className="font-semibold text-gray-800 mt-0.5">Java {data.estadoOperativo.versionJava}</p>
              <span className="text-xs text-blue-600 font-medium">Spring Boot {data.estadoOperativo.versionSpringBoot}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
