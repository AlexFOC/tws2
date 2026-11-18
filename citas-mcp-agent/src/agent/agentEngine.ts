import { PromptDefenseService } from '../security/promptDefense.js'
import { MedicalToolsService } from '../tools/medicalTools.js'
import axios from 'axios'

export interface AgentChatRequest {
  mensaje: string
  usuarioId: number
  rol: string
}

export interface AgentChatResponse {
  respuesta: string
  herramientaEjecutada?: string
  resultadoHerramienta?: any
  bloqueadoPorSeguridad?: boolean
}

export class AgentEngine {

  /**
   * Procesa la solicitud conversacional del usuario a través de las defensas y herramientas MCP.
   */
  public static async procesarMensaje(request: AgentChatRequest): Promise<AgentChatResponse> {
    const { mensaje, usuarioId } = request

    // ========================================================================
    // PASO 1: Capa de Defensa Anti-Prompt Injection (Pre-LLM Guardrail)
    // ========================================================================
    const analisisSeguridad = PromptDefenseService.analizarEntrada(mensaje)
    if (!analisisSeguridad.esSeguro) {
      console.warn(`[SEGURIDAD] Prompt Injection detectado: ${analisisSeguridad.patronDetectado} | IP/Usuario: ${usuarioId}`)
      return {
        respuesta: `🛡️ ${analisisSeguridad.motivoBloqueo} Por seguridad del sistema médico, esta solicitud no puede ser procesada.`,
        bloqueadoPorSeguridad: true
      }
    }

    const textoLimpio = analisisSeguridad.textoSanitizado.toLowerCase()

    // ========================================================================
    // PASO 2: Orquestador Inteligente de Intenciones y Herramientas MCP
    // ========================================================================

    // 1. Intención: Consultar Especialidades / Médicos
    if (textoLimpio.includes('médico') || textoLimpio.includes('medico') || textoLimpio.includes('doctor') || textoLimpio.includes('especialidad')) {
      let especialidad: string | undefined = undefined
      if (textoLimpio.includes('cardio')) especialidad = 'Cardiologia'
      else if (textoLimpio.includes('pedia')) especialidad = 'Pediatria'
      else if (textoLimpio.includes('derma')) especialidad = 'Dermatologia'
      else if (textoLimpio.includes('trauma')) especialidad = 'Traumatologia'

      const medicos = await MedicalToolsService.buscarMedicos({ especialidad })
      
      if (medicos.length === 0) {
        return {
          respuesta: `Actualmente no encontré médicos disponibles para la especialidad solicitada.`,
          herramientaEjecutada: 'buscar_medicos',
          resultadoHerramienta: []
        }
      }

      const listaFormateada = medicos.map((m: any) => 
        `• **${m.nombre}** — Especialidad: ${m.especialidad} (Consultorio: ${m.consultorio || 'General'}, Turnos de ${m.duracionCitaMinutos} min)`
      ).join('\n')

      return {
        respuesta: `He consultado el catálogo de médicos mediante la herramienta MCP:\n\n${listaFormateada}\n\n¿Deseas consultar la disponibilidad de algún médico en particular?`,
        herramientaEjecutada: 'buscar_medicos',
        resultadoHerramienta: medicos
      }
    }

    // 2. Intención: Consultar Disponibilidad / Horarios
    if (textoLimpio.includes('horario') || textoLimpio.includes('disponib') || textoLimpio.includes('turno')) {
      // Buscar el primer médico disponible para la demo o ID 1
      const medicos = await MedicalToolsService.buscarMedicos({})
      if (medicos.length > 0) {
        const medicoId = medicos[0].id
        const fecha = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0] // mañana
        const slots = await MedicalToolsService.consultarDisponibilidad({ medicoId, fecha })

        const disponibles = slots.turnosDisponibles.map((s: any) => s.horaInicio.slice(0, 5)).join(', ')

        return {
          respuesta: `Consulté los turnos con la herramienta MCP para el médico **${medicos[0].nombre}** el día **${fecha}**:\n\n🕒 **Horarios libres:** ${disponibles || 'Sin cupos disponibles para esta fecha.'}\n\nIndícame a qué hora te gustaría agendar tu cita.`,
          herramientaEjecutada: 'consultar_disponibilidad',
          resultadoHerramienta: slots
        }
      }
    }

    // 3. Intención: Consultar Mis Citas
    if (textoLimpio.includes('mis citas') || textoLimpio.includes('mi cita') || textoLimpio.includes('historial')) {
      const citas = await MedicalToolsService.consultarCitasPaciente({ pacienteId: usuarioId })
      if (citas.length === 0) {
        return {
          respuesta: 'No tienes citas activas ni pasadas registradas actualmente.',
          herramientaEjecutada: 'consultar_citas_paciente',
          resultadoHerramienta: []
        }
      }
      const resumenCitas = citas.map((c: any) => 
        `• Cita **${c.codigo}** con ${c.medico} (${c.especialidad}) el ${c.fechaHora.replace('T', ' a las ')} — Estado: **${c.estado}**`
      ).join('\n')

      return {
        respuesta: `Aquí tienes el registro de tus citas médicas:\n\n${resumenCitas}`,
        herramientaEjecutada: 'consultar_citas_paciente',
        resultadoHerramienta: citas
      }
    }

    // 4. Intención: Métricas del Centro Médico (Dashboard)
    if (textoLimpio.includes('métrica') || textoLimpio.includes('metrica') || textoLimpio.includes('kpi') || textoLimpio.includes('estadística')) {
      const kpis = await MedicalToolsService.obtenerMetricasDashboard()
      return {
        respuesta: `📊 **Métricas Operativas del Centro Médico (vía MCP):**\n• Citas hoy: **${kpis.citasHoy}**\n• Citas este mes: **${kpis.citasMes}**\n• Tasa de ocupación: **${kpis.tasaOcupacion}%**\n• Tasa de cancelación: **${kpis.tasaCancelacion}%**\n• Médicos activos: **${kpis.totalMedicosActivos}**`,
        herramientaEjecutada: 'obtener_metricas_dashboard',
        resultadoHerramienta: kpis
      }
    }

    // 5. Respuesta conversacional general orientativa
    return {
      respuesta: `Hola. Como asistente médico inteligente con acceso a Tools MCP, puedo:\n1. 🔍 **Buscar médicos:** "Muéstrame cardiólogos disponibles"\n2. 📅 **Consultar disponibilidad:** "Ver horarios para mañana"\n3. 📋 **Consultar tus citas:** "Ver mis citas"\n4. 📊 **Consultar métricas:** "Ver estadísticas del centro médico"\n\n¿En qué te puedo ayudar?`
    }
  }
}
