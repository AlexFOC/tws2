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
