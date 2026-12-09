import axios from 'axios'

const AGENT_ORIGIN = (import.meta.env.VITE_AGENT_URL || '').replace(/\/$/, '')
const STREAM_URL = AGENT_ORIGIN ? `${AGENT_ORIGIN}/api/chat/stream` : '/api/chat/stream'
const SYNC_URL = AGENT_ORIGIN ? `${AGENT_ORIGIN}/api/chat` : '/api/chat'

export interface StreamPayload {
  mensaje: string
  usuarioId: number | string
  rol: string
  context?: any
}

export interface StreamCallbacks {
  onStatus?: (status: string, lane?: string) => void
  onToken: (token: string, accumulated: string) => void
  onMeta?: (meta: any) => void
  onError?: (error: any) => void
  onDone: (reply: string, data?: any) => void
}

/**
 * Cliente de Streaming SSE de Baja Latencia para el Asistente Médico IA.
 * Consume /api/chat/stream con Fetch ReadableStream para lograr TTFT < 800ms.
 * Hace fallback automático a /api/chat en caso de error de conexión.
 */
export async function streamChatMessage(
  payload: StreamPayload,
  callbacks: StreamCallbacks
): Promise<void> {
  const token = localStorage.getItem('token')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream'
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  try {
    const response = await fetch(STREAM_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    })

    if (!response.ok || !response.body) {
      throw new Error(`HTTP error ${response.status}`)
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let fullReply = ''
    let lastData: any = null

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const events = buffer.split('\n\n')
      buffer = events.pop() || ''

      for (const rawEvent of events) {
        if (!rawEvent.trim()) continue

        let eventType = 'message'
        let eventData = ''

        const lines = rawEvent.split('\n')
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim()
          } else if (line.startsWith('data:')) {
            eventData = line.slice(5).trim()
          }
        }

        if (!eventData) continue

        try {
          const parsed = JSON.parse(eventData)

          if (eventType === 'status') {
            callbacks.onStatus?.(parsed.status, parsed.lane)
          } else if (eventType === 'token') {
            fullReply = parsed.accumulated || (fullReply + parsed.token)
            callbacks.onToken(parsed.token, fullReply)
          } else if (eventType === 'meta') {
            callbacks.onMeta?.(parsed)
          } else if (eventType === 'done') {
            lastData = parsed
            fullReply = parsed.reply || fullReply
            callbacks.onDone(fullReply, parsed)
            return
          }
        } catch {
          // Si no es JSON puro, emitir token plano
          fullReply += eventData
          callbacks.onToken(eventData, fullReply)
        }
      }
    }

    if (fullReply) {
      callbacks.onDone(fullReply, lastData)
    }
  } catch (err: any) {
    console.warn('Streaming SSE no disponible, usando fallback síncrono /api/chat:', err)
    try {
      const res = await axios.post(SYNC_URL, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })
      const text = res.data.respuesta || res.data.reply || 'He procesado tu solicitud.'
      callbacks.onToken(text, text)
      callbacks.onDone(text, res.data)
    } catch (fallbackErr) {
      callbacks.onError?.(fallbackErr)
    }
  }
}
