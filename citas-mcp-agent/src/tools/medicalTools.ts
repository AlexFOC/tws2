import axios from 'axios'
import { z } from 'zod'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8080/api/v1'

// Cliente HTTP interno para llamar a la API de Spring Boot
const apiClient = axios.create({
  baseURL: BACKEND_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// ============================================================================
// Esquemas de validación Zod (Capa 3 de defensa: Tipado estricto de parámetros)
// ============================================================================

export const BuscarMedicosSchema = z.object({
  especialidad: z.string().max(100).optional().describe('Nombre de la especialidad médica (ej. Cardiologia, Pediatria)'),
  nombre: z.string().max(100).optional().describe('Nombre o apellido del médico a buscar')
})

export const ConsultarDisponibilidadSchema = z.object({
  medicoId: z.number().int().positive().describe('ID numérico del médico'),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido. Debe ser YYYY-MM-DD').describe('Fecha de consulta (YYYY-MM-DD)')
})

export const AgendarCitaSchema = z.object({
  pacienteId: z.number().int().positive().describe('ID numérico del paciente'),
  medicoId: z.number().int().positive().describe('ID numérico del médico'),
  fechaHoraInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, 'Formato ISO-8601 requerido: YYYY-MM-DDTHH:mm:ss').describe('Fecha y hora de inicio de la cita'),
  motivo: z.string().min(5).max(500).describe('Motivo médico o síntomas de la consulta')
})

export const CancelarCitaSchema = z.object({
  citaId: z.number().int().positive().describe('ID numérico de la cita médica a cancelar'),
  motivo: z.string().min(5).max(500).describe('Motivo justificado de la cancelación')
})

export const ConsultarCitasPacienteSchema = z.object({
  pacienteId: z.number().int().positive().describe('ID numérico del paciente')
})

// ============================================================================
// Implementación de las Tools que ejecutan llamadas sobre Spring Boot
// ============================================================================

export class MedicalToolsService {

  public static async buscarMedicos(params: z.infer<typeof BuscarMedicosSchema>) {
    try {
      const { data: medicos } = await apiClient.get('/medicos')
      let filtrados = medicos

      if (params.especialidad) {
        const espLower = params.especialidad.toLowerCase()
        filtrados = filtrados.filter((m: any) =>
          m.nombreEspecialidad?.toLowerCase().includes(espLower)
        )
      }

      if (params.nombre) {
        const nomLower = params.nombre.toLowerCase()
        filtrados = filtrados.filter((m: any) =>
          m.nombreCompleto?.toLowerCase().includes(nomLower)
        )
      }

      return filtrados.map((m: any) => ({
        id: m.id,
        nombre: m.nombreCompleto,
        especialidad: m.nombreEspecialidad,
        consultorio: m.consultorio,
        duracionCitaMinutos: m.duracionCitaMinutos
      }))
    } catch (err: any) {
      throw new Error(`Error consultando médicos: ${err.response?.data?.mensaje || err.message}`)
    }
  }

  public static async consultarDisponibilidad(params: z.infer<typeof ConsultarDisponibilidadSchema>) {
    try {
      const { data: slots } = await apiClient.get(
        `/medicos/${params.medicoId}/disponibilidad?fecha=${params.fecha}`
      )
      return {
        medicoId: params.medicoId,
        fecha: params.fecha,
        turnosDisponibles: slots.filter((s: any) => s.disponible),
        turnosOcupados: slots.filter((s: any) => !s.disponible).length
      }
    } catch (err: any) {
      throw new Error(`Error consultando turnos: ${err.response?.data?.mensaje || err.message}`)
    }
  }

  public static async agendarCita(params: z.infer<typeof AgendarCitaSchema>) {
    try {
      // Normalizar formato de fecha si no tiene segundos
      const fechaHoraInicio = params.fechaHoraInicio.length === 16 
        ? `${params.fechaHoraInicio}:00` 
        : params.fechaHoraInicio

      const { data: cita } = await apiClient.post('/citas', {
        pacienteId: params.pacienteId,
        medicoId: params.medicoId,
        fechaHoraInicio,
        motivo: params.motivo
      })

      return {
        mensaje: 'Cita médica agendada exitosamente',
        citaId: cita.id,
        codigoCita: cita.codigoCita,
        medico: cita.nombreMedico,
        especialidad: cita.especialidad,
        paciente: cita.nombrePaciente,
        fechaHora: cita.fechaHoraInicio,
        estado: cita.estado
      }
    } catch (err: any) {
      throw new Error(`No se pudo agendar la cita: ${err.response?.data?.mensaje || err.message}`)
    }
  }

  public static async cancelarCita(params: z.infer<typeof CancelarCitaSchema>) {
    try {
      const { data: cita } = await apiClient.post(`/citas/${params.citaId}/cancelar`, {
        motivoCancelacion: params.motivo
      })
      return {
        mensaje: 'Cita cancelada con éxito',
        codigoCita: cita.codigoCita,
        nuevoEstado: cita.estado,
        motivo: params.motivo
      }
    } catch (err: any) {
      throw new Error(`No se pudo cancelar la cita: ${err.response?.data?.mensaje || err.message}`)
    }
  }

  public static async consultarCitasPaciente(params: z.infer<typeof ConsultarCitasPacienteSchema>) {
    try {
      const { data: citas } = await apiClient.get(`/citas/paciente/${params.pacienteId}`)
      return citas.map((c: any) => ({
        id: c.id,
        codigo: c.codigoCita,
        medico: c.nombreMedico,
        especialidad: c.especialidad,
        fechaHora: c.fechaHoraInicio,
        estado: c.estado,
        motivo: c.motivo
      }))
    } catch (err: any) {
      throw new Error(`Error consultando citas del paciente: ${err.response?.data?.mensaje || err.message}`)
    }
  }

  public static async obtenerMetricasDashboard() {
    try {
      const { data: kpis } = await apiClient.get('/dashboard/kpis')
      return kpis
    } catch (err: any) {
      throw new Error(`Error consultando métricas: ${err.response?.data?.mensaje || err.message}`)
    }
  }
}
