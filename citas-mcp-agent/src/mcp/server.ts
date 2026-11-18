import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js'
import {
  MedicalToolsService,
  BuscarMedicosSchema,
  ConsultarDisponibilidadSchema,
  AgendarCitaSchema,
  CancelarCitaSchema,
  ConsultarCitasPacienteSchema
} from '../tools/medicalTools.js'

// Definición de las Tools según el estándar de Model Context Protocol (MCP)
export const MEDICAL_MCP_TOOLS: Tool[] = [
  {
    name: 'buscar_medicos',
    description: 'Busca médicos del centro médico filtrando opcionalmente por especialidad o nombre.',
    inputSchema: {
      type: 'object',
      properties: {
        especialidad: {
          type: 'string',
          description: 'Nombre de la especialidad (ej. Cardiología, Pediatría)'
        },
        nombre: {
          type: 'string',
          description: 'Nombre del médico a buscar'
        }
      }
    }
  },
  {
    name: 'consultar_disponibilidad',
    description: 'Consulta los turnos y franjas horarias disponibles de un médico para una fecha específica (YYYY-MM-DD).',
    inputSchema: {
      type: 'object',
      properties: {
        medicoId: {
          type: 'number',
          description: 'ID del médico'
        },
        fecha: {
          type: 'string',
          description: 'Fecha en formato YYYY-MM-DD (ej. 2026-11-20)'
        }
      },
      required: ['medicoId', 'fecha']
    }
  },
  {
    name: 'agendar_cita',
    description: 'Reserva formalmente una cita médica con un médico en una fecha y hora específica.',
    inputSchema: {
      type: 'object',
      properties: {
        pacienteId: {
          type: 'number',
          description: 'ID del paciente'
        },
        medicoId: {
          type: 'number',
          description: 'ID del médico'
        },
        fechaHoraInicio: {
          type: 'string',
          description: 'Fecha y hora en formato ISO-8601 (ej. 2026-11-20T10:00:00)'
        },
        motivo: {
          type: 'string',
          description: 'Motivo o síntoma de la consulta médica'
        }
      },
      required: ['pacienteId', 'medicoId', 'fechaHoraInicio', 'motivo']
    }
  },
  {
    name: 'cancelar_cita',
    description: 'Cancela una cita médica existente indicando el motivo de cancelación.',
    inputSchema: {
      type: 'object',
      properties: {
        citaId: {
          type: 'number',
          description: 'ID de la cita médica a cancelar'
        },
        motivo: {
          type: 'string',
          description: 'Motivo justificado de la cancelación'
        }
      },
      required: ['citaId', 'motivo']
    }
  },
  {
    name: 'consultar_citas_paciente',
    description: 'Obtiene el listado de citas activas e históricas de un paciente.',
    inputSchema: {
      type: 'object',
      properties: {
        pacienteId: {
          type: 'number',
          description: 'ID del paciente'
        }
      },
      required: ['pacienteId']
    }
  },
  {
    name: 'obtener_metricas_dashboard',
    description: 'Obtiene las métricas y KPIs clave de ocupación y citas del centro médico.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
]

export function createMcpServer(): Server {
  const server = new Server(
    {
      name: 'centro-medico-mcp-server',
      version: '1.0.0'
    },
    {
      capabilities: {
        tools: {}
      }
    }
  )

  // 1. Manejador para listar herramientas MCP
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: MEDICAL_MCP_TOOLS
    }
  })

  // 2. Manejador para ejecutar una herramienta MCP
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params

    try {
      switch (name) {
        case 'buscar_medicos': {
          const params = BuscarMedicosSchema.parse(args || {})
          const resultado = await MedicalToolsService.buscarMedicos(params)
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        case 'consultar_disponibilidad': {
          const params = ConsultarDisponibilidadSchema.parse(args || {})
          const resultado = await MedicalToolsService.consultarDisponibilidad(params)
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        case 'agendar_cita': {
          const params = AgendarCitaSchema.parse(args || {})
          const resultado = await MedicalToolsService.agendarCita(params)
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        case 'cancelar_cita': {
          const params = CancelarCitaSchema.parse(args || {})
          const resultado = await MedicalToolsService.cancelarCita(params)
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        case 'consultar_citas_paciente': {
          const params = ConsultarCitasPacienteSchema.parse(args || {})
          const resultado = await MedicalToolsService.consultarCitasPaciente(params)
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        case 'obtener_metricas_dashboard': {
          const resultado = await MedicalToolsService.obtenerMetricasDashboard()
          return {
            content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }]
          }
        }

        default:
          throw new Error(`Herramienta MCP no reconocida: ${name}`)
      }
    } catch (error: any) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Error al ejecutar la herramienta ${name}: ${error.message}` }]
      }
    }
  })

  return server
}
