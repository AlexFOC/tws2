import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { AgentEngine } from './agent/agentEngine.js'
import { createMcpServer, MEDICAL_MCP_TOOLS } from './mcp/server.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors())
app.use(express.json())

// Instancia del Servidor MCP oficial
const mcpServer = createMcpServer()

// Endpoint de verificación de estado (Healthcheck para Docker)
app.get('/health', (_req, res) => {
  res.json({
    status: 'UP',
    service: 'citas-mcp-agent',
    timestamp: new Date().toISOString(),
    mcpToolsLoaded: MEDICAL_MCP_TOOLS.length
  })
})

// Endpoint para consultar el catálogo de herramientas MCP registradas
app.get('/api/mcp/tools', (_req, res) => {
  res.json({
    tools: MEDICAL_MCP_TOOLS
  })
})

// Endpoint principal del Chatbot para el Frontend React
app.post('/api/chat', async (req, res) => {
  try {
    const { mensaje, usuarioId = 1, rol = 'ROLE_PACIENTE' } = req.body

    if (!mensaje || typeof mensaje !== 'string') {
      res.status(400).json({ error: 'El campo "mensaje" es obligatorio y debe ser texto.' })
      return
    }

    const respuesta = await AgentEngine.procesarMensaje({
      mensaje,
      usuarioId: Number(usuarioId),
      rol
    })

    res.json(respuesta)
  } catch (error: any) {
    console.error('Error en /api/chat:', error)
    res.status(500).json({
      error: 'Error interno en el agente MCP',
      mensaje: error.message
    })
  }
})

app.listen(PORT, () => {
  console.log(`====================================================`)
  console.log(`🤖 Agente Médico MCP ejecutándose en http://localhost:${PORT}`)
  console.log(`🛡️  Defensa contra Prompt Injection: ACTIVADA`)
  console.log(`🛠️  Herramientas MCP registradas: ${MEDICAL_MCP_TOOLS.length}`)
  console.log(`====================================================`)
})
