import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Send, Bot, User, ShieldCheck, Sparkles } from 'lucide-react'
import { ChatMessageText } from '../components/ChatMessageText'
import { streamChatMessage } from '../lib/chatStream'

interface Mensaje {
  id: string
  remitente: 'usuario' | 'asistente'
  texto: string
  herramientaUsada?: string
  datosHerramienta?: any
  timestamp: Date
}

export default function ChatPage() {
  const { usuario } = useAuth()
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    {
      id: '1',
      remitente: 'asistente',
      texto: `¡Hola ${usuario?.nombreCompleto || ''}! Soy el Asistente Virtual del Centro Médico habilitado con Model Context Protocol (MCP). Puedo ayudarte a consultar disponibilidad de médicos, agendar citas o resolver dudas. ¿En qué te puedo colaborar hoy?`,
      timestamp: new Date()
    }
  ])
  const [input, setInput] = useState('')
  const [contexto, setContexto] = useState<any>({})
  const [cargando, setCargando] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensajes])

  const sugerencias = [
    'Quiero agendar una cita con el Dr. Carlos Gómez para el lunes a las 09:30',
    'Mostrar mis citas activas',
    'Ver horarios disponibles de Cardiología para el lunes',
    '¿Qué médicos y especialidades atienden?',
    'Quiero cancelar mi cita'
  ]

  const enviarMensaje = async (textoAEnviar?: string) => {
    const texto = textoAEnviar || input
    if (!texto.trim() || cargando) return

    const nuevoMensajeUsuario: Mensaje = {
      id: Date.now().toString(),
      remitente: 'usuario',
      texto: texto.trim(),
      timestamp: new Date()
    }

    const botMsgId = (Date.now() + 1).toString()
    setMensajes(prev => [
      ...prev,
      nuevoMensajeUsuario,
      {
        id: botMsgId,
        remitente: 'asistente',
        texto: '',
        timestamp: new Date()
      }
    ])
    setInput('')
    setCargando(true)

    try {
      await streamChatMessage(
        {
          mensaje: texto.trim(),
          usuarioId: usuario?.id || 1,
          rol: usuario?.rol || 'ROLE_PACIENTE',
          context: contexto
        },
        {
          onToken: (_token, accumulated) => {
            setMensajes(prev =>
              prev.map(m => (m.id === botMsgId ? { ...m, texto: accumulated } : m))
            )
          },
          onDone: (reply, data) => {
            if (data?.context) {
              setContexto(data.context)
            }
            setMensajes(prev =>
              prev.map(m =>
                m.id === botMsgId
                  ? {
                      ...m,
                      texto: reply,
                      herramientaUsada: data?.herramientaEjecutada,
                      datosHerramienta: data?.resultadoHerramienta
                    }
                  : m
              )
            )
            setCargando(false)
          },
          onError: (err: any) => {
            const errorMsg =
              err?.response?.data?.mensaje ||
              'Lo siento, no pude comunicarme con el agente inteligente. Verifica que el servicio de chat esté activo.'
            setMensajes(prev =>
              prev.map(m =>
                m.id === botMsgId ? { ...m, texto: `⚠️ ${errorMsg}` } : m
              )
            )
            setCargando(false)
          }
        }
      )
    } catch {
      setCargando(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-8rem)] flex flex-col bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/10 rounded-xl backdrop-blur-xs">
            <Bot className="w-6 h-6 text-blue-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-base">Asistente Médico IA</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/40 text-blue-100 border border-blue-400/30">
                MCP Protocol
              </span>
            </div>
            <p className="text-xs text-blue-200">Capacitado para agendar, cancelar y consultar turnos</p>
          </div>
        </div>

        {/* Badge de seguridad */}
        <div className="flex items-center gap-1.5 bg-green-500/20 text-green-200 border border-green-400/30 px-3 py-1 rounded-full text-xs">
          <ShieldCheck className="w-4 h-4 text-green-300" />
          <span className="hidden sm:inline">Defensa Anti-Prompt Injection Activa</span>
        </div>
      </div>

      {/* Mensajes */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50">
        {mensajes.map(m => (
          <div
            key={m.id}
            className={`flex items-start gap-2.5 ${m.remitente === 'usuario' ? 'justify-end' : 'justify-start'}`}
          >
            {m.remitente === 'asistente' && (
              <div className="w-8 h-8 rounded-full bg-blue-700 text-white flex items-center justify-center flex-shrink-0 mt-1 shadow-sm">
                <Bot className="w-4 h-4" />
              </div>
            )}

            <div className={`max-w-[80%] rounded-2xl px-4 py-3 shadow-xs text-sm ${
              m.remitente === 'usuario'
                ? 'bg-blue-700 text-white rounded-tr-none'
                : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
            }`}>
              <ChatMessageText text={m.texto} isUser={m.remitente === 'usuario'} />

              {/* Si ejecutó una Tool de MCP, mostrar tarjeta enriquecida */}
              {m.herramientaUsada && (
                <div className="mt-2.5 pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                    <Sparkles className="w-3 h-3 text-blue-600" />
                    MCP: {m.herramientaUsada}
                  </span>
                  {m.herramientaUsada === 'agendar_cita' && (
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      ✅ Cita Agendada
                    </span>
                  )}
                  {m.herramientaUsada === 'cancelar_cita' && (
                    <span className="text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                      🗑️ Cita Cancelada
                    </span>
                  )}
                  {m.herramientaUsada === 'consultar_citas_paciente' && (
                    <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      📋 Historial
                    </span>
                  )}
                  {m.herramientaUsada === 'consultar_disponibilidad' && (
                    <span className="text-[11px] font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      🕒 Horarios
                    </span>
                  )}
                </div>
              )}

              <span className={`block text-[10px] mt-1 ${m.remitente === 'usuario' ? 'text-blue-200 text-right' : 'text-gray-400'}`}>
                {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {m.remitente === 'usuario' && (
              <div className="w-8 h-8 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center flex-shrink-0 mt-1">
                <User className="w-4 h-4" />
              </div>
            )}
          </div>
        ))}

        {cargando && (
          <div className="flex items-center gap-2 text-gray-400 text-xs italic">
            <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-blue-700" />
            <span>El asistente médico está consultando las herramientas MCP...</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Sugerencias rápidas */}
      <div className="px-4 py-2 border-t border-gray-100 bg-white flex gap-2 overflow-x-auto text-xs">
        {sugerencias.map((sug, i) => (
          <button
            key={i}
            onClick={() => enviarMensaje(sug)}
            className="px-3 py-1.5 bg-gray-100 hover:bg-blue-50 hover:text-blue-700 rounded-full text-gray-600 whitespace-nowrap transition-colors"
          >
            {sug}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={e => {
          e.preventDefault()
          enviarMensaje()
        }}
        className="p-3 border-t bg-white flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Escribe tu consulta o pide agendar una cita médica..."
          disabled={cargando}
          className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={!input.trim() || cargando}
          className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white p-2.5 rounded-xl transition-colors"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}
