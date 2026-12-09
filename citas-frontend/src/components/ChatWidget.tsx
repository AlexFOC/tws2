import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Send, Bot, User, Sparkles, X } from 'lucide-react'
import { ChatMessageText } from './ChatMessageText'
import { streamChatMessage } from '../lib/chatStream'

interface Mensaje {
  id: string
  remitente: 'usuario' | 'asistente'
  texto: string
  herramientaUsada?: string
  datosHerramienta?: any
  timestamp: Date
}

export default function ChatWidget() {
  const { usuario } = useAuth()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    {
      id: '1',
      remitente: 'asistente',
      texto: `¡Hola ${usuario?.nombreCompleto || ''}! Soy el Asistente Médico IA con protocolo MCP. Puedo ayudarte a agendar citas, consultar horarios, revisar tus citas o cancelarlas. ¿En qué te puedo colaborar hoy?`,
      timestamp: new Date()
    }
  ])
  const [input, setInput] = useState('')
  const [contexto, setContexto] = useState<any>({})
  const [cargando, setCargando] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (abierto) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [mensajes, abierto])

  const sugerencias = [
    'Quiero agendar una cita para traumatología',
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
              'No pude comunicarme con el asistente. Verifica que el servicio esté activo.'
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
    <>
      {/* Botón Flotante / Burbuja */}
      <div className="fixed bottom-6 right-6 z-50 flex items-center">
        {!abierto && (
          <button
            onClick={() => setAbierto(true)}
            className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-r from-blue-700 to-indigo-700 text-white shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
            title="Abrir Asistente Médico IA"
          >
            <Bot className="w-7 h-7" />
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white"></span>
            </span>
          </button>
        )}
      </div>

      {/* Ventana Flotante del Asistente */}
      {abierto && (
        <div className="fixed bottom-6 right-6 z-50 w-[92vw] sm:w-[420px] h-[580px] max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-3.5 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-white/10 rounded-xl backdrop-blur-xs">
                <Bot className="w-5 h-5 text-blue-200" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm leading-tight">Asistente Médico IA</h3>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-blue-500/40 text-blue-100 border border-blue-400/30">
                    MCP
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <p className="text-[11px] text-blue-100">En línea • Agenda y cancela citas</p>
                </div>
              </div>
            </div>

            <button
              onClick={() => setAbierto(false)}
              className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              title="Cerrar asistente"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Área de Mensajes */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-gray-50/60">
            {mensajes.filter(m => m.remitente === 'usuario' || m.texto.length > 0).map(m => (
              <div
                key={m.id}
                className={`flex items-start gap-2 ${m.remitente === 'usuario' ? 'justify-end' : 'justify-start'}`}
              >
                {m.remitente === 'asistente' && (
                  <div className="w-7 h-7 rounded-full bg-blue-700 text-white flex items-center justify-center flex-shrink-0 mt-0.5 shadow-xs">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-xs text-xs sm:text-sm ${
                  m.remitente === 'usuario'
                    ? 'bg-blue-700 text-white rounded-tr-none'
                    : 'bg-white text-gray-800 border border-gray-100 rounded-tl-none'
                }`}>
                  <ChatMessageText text={m.texto} isUser={m.remitente === 'usuario'} />

                  {/* Badges de Herramientas MCP */}
                  {m.herramientaUsada && (
                    <div className="mt-2 pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                        <Sparkles className="w-2.5 h-2.5 text-blue-600" />
                        {m.herramientaUsada}
                      </span>
                      {m.herramientaUsada === 'agendar_cita' && (
                        <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          ✅ Cita Agendada
                        </span>
                      )}
                      {m.herramientaUsada === 'cancelar_cita' && (
                        <span className="text-[10px] font-medium text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                          🗑️ Cita Cancelada
                        </span>
                      )}
                      {m.herramientaUsada === 'consultar_citas_paciente' && (
                        <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                          📋 Historial
                        </span>
                      )}
                      {m.herramientaUsada === 'consultar_disponibilidad' && (
                        <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                          🕒 Horarios
                        </span>
                      )}
                    </div>
                  )}

                  <span className={`block text-[9px] mt-1 ${m.remitente === 'usuario' ? 'text-blue-200 text-right' : 'text-gray-400'}`}>
                    {m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {m.remitente === 'usuario' && (
                  <div className="w-7 h-7 rounded-full bg-gray-200 text-gray-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))}

            {cargando && (
              <div className="flex items-center gap-2 text-gray-400 text-xs italic pl-2">
                <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-blue-700" />
                <span>Consultando con el centro médico...</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Sugerencias Rápidas */}
          <div className="px-3 py-1.5 border-t border-gray-100 bg-white flex gap-1.5 overflow-x-auto text-[11px] no-scrollbar">
            {sugerencias.map((sug, i) => (
              <button
                key={i}
                onClick={() => enviarMensaje(sug)}
                className="px-2.5 py-1 bg-gray-100 hover:bg-blue-50 hover:text-blue-700 rounded-full text-gray-600 whitespace-nowrap transition-colors flex-shrink-0 cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>

          {/* Input Footer */}
          <form
            onSubmit={e => {
              e.preventDefault()
              enviarMensaje()
            }}
            className="p-2.5 border-t bg-white flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Escribe tu consulta o pide agendar una cita..."
              disabled={cargando}
              className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || cargando}
              className="bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white p-2 rounded-xl transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  )
}
