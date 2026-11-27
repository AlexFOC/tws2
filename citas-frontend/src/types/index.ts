// Enums y tipos compartidos
export type Rol = 'ROLE_ADMIN' | 'ROLE_MEDICO' | 'ROLE_PACIENTE' | 'ROLE_RECEPCIONISTA'
export type EstadoCita = 'PENDIENTE' | 'CONFIRMADA' | 'ATENDIDA' | 'CANCELADA' | 'NO_ASISTIO'

// Auth
export interface AuthResponse {
  token: string
  tipoToken: string
  id: number
  email: string
  nombreCompleto: string
  rol: Rol
  expiracionEn: number
}

export interface UsuarioResponse {
  id: number
  nombre: string
  apellido: string
  email: string
  rol: Rol
  activo: boolean
}

// Especialidades
export interface EspecialidadResponse {
  id: number
  nombre: string
  descripcion: string
  activa: boolean
}

// Médicos
export interface MedicoResponse {
  id: number
  usuarioId: number
  nombreCompleto: string
  email: string
  especialidadId: number
  nombreEspecialidad: string
  numeroColegiatura: string
  duracionCitaMinutos: number
  consultorio: string
  activo: boolean
}

export interface HorarioResponse {
  id: number
  diaSemana: string
  horaInicio: string
  horaFin: string
  activo: boolean
}

export interface SlotDisponibleResponse {
  horaInicio: string
  horaFin: string
  disponible: boolean
}

// Pacientes
export interface PacienteResponse {
  id: number
  usuarioId: number
  nombreCompleto: string
  email: string
  dni: string
  telefono: string
  fechaNacimiento: string
  direccion: string
  numeroHistorialClinico: string
  activo: boolean
}

// Citas
export interface CitaResponse {
  id: number
  codigoCita: string
  pacienteId: number
  nombrePaciente: string
  dniPaciente: string
  medicoId: number
  nombreMedico: string
  especialidad: string
  fechaHoraInicio: string
  fechaHoraFin: string
  motivo: string
  estado: EstadoCita
  notasDiagnostico: string
  motivoCancelacion: string
}

// Dashboard
export interface KpiResponse {
  citasHoy: number
  citasPendientesHoy: number
  citasAtendidas: number
  citasCanceladasHoy: number
  citasMes: number
  citasAtendidasMes: number
  citasCanceladasMes: number
  totalCitas: number
  totalMedicosActivos: number
  totalPacientesActivos: number
  totalEspecialidades: number
  tasaOcupacion: number
  tasaCancelacion: number
  tasaNoAsistio: number
}

export interface CitasPorEspecialidadResponse {
  especialidadId: number
  nombreEspecialidad: string
  totalCitas: number
  citasAtendidas: number
  citasCanceladas: number
  citasPendientes: number
}

export interface CitasPorMedicoResponse {
  medicoId: number
  nombreMedico: string
  especialidad: string
  totalCitas: number
  citasAtendidas: number
  citasCanceladas: number
  tasaAsistencia: number
}

export interface CitasPorDiaResponse {
  fecha: string
  totalCitas: number
  citasAtendidas: number
  citasCanceladas: number
}

export interface HorasPicoResponse {
  franjaHoraria: string
  totalCitas: number
}

export interface ResumenDashboardResponse {
  kpis: KpiResponse
  citasPorEspecialidad: CitasPorEspecialidadResponse[]
  topMedicos: CitasPorMedicoResponse[]
  citasUltimosMeses: CitasPorDiaResponse[]
  horasPico: HorasPicoResponse[]
  estadoOperativo?: EstadoOperativoBackendResponse
}

export interface EstadoOperativoBackendResponse {
  estadoGeneral: string
  baseDatosEstado: string
  baseDatosMotor: string
  memoriaJvmUsadaMb: number
  memoriaJvmMaxMb: number
  porcentajeMemoriaUsada: number
  hilosJvmActivos: number
  uptimeSegundos: number
  tiempoActivoFormateado: string
  versionJava: string
  versionSpringBoot: string
  totalErroresControlados: number
}

export interface ErrorLogDTO {
  timestamp: string
  status: number
  error: string
  path: string
  mensaje: string
}

export interface PerfilMedicoResumen {
  medicoId: number
  especialidadId: number
  nombreEspecialidad: string
  numeroColegiatura: string
  consultorio: string
  duracionCitaMinutos: number
}

export interface PerfilPacienteResumen {
  pacienteId: number
  dni: string
  numeroHistorialClinico: string
}

export interface UsuarioDetalleResponse {
  id: number
  nombre: string
  apellido: string
  nombreCompleto: string
  email: string
  rol: Rol
  activo: boolean
  fechaCreacion?: string
  fechaModificacion?: string
  perfilMedico?: PerfilMedicoResumen | null
  perfilPaciente?: PerfilPacienteResumen | null
}

export interface SupervisionAgenteResponse {
  status: string
  mcp_server: {
    connected: boolean
    url: string
    transport: string
    protocol_version: string
    tools_count: number
    tools: { name: string; description: string; parameters?: unknown }[]
  }
  agent: {
    name: string
    version: string
    framework: string
    model: string
    provider: string
  }
  security: {
    guardrail_status: string
    max_input_length: number
    total_incidents_blocked: number
    rules_active: string[]
    incidents: {
      timestamp: string
      user_id: string
      pattern_detected: string
      block_reason: string
      preview: string
    }[]
  }
}

// Auditoria
export interface AuditoriaCitaResponse {
  id: number
  citaId: number
  tipoEvento: string
  usuarioResponsable: string
  rolUsuario: string
  ipOrigen: string
  fechaHora: string
  estadoAnterior: string
  estadoNuevo: string
  motivoCambio: string
  detalles: string
}

// Paginación
export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  size: number
  number: number
}

// Error estándar
export interface ErrorResponse {
  timestamp: string
  status: number
  error: string
  mensaje: string
  path: string
  erroresValidacion?: { campo: string; mensaje: string; valorRechazado: unknown }[]
}
