import React from 'react'

interface ChatMessageTextProps {
  text: string
  isUser?: boolean
}

/**
 * Renderiza texto conversacional con soporte ligero y seguro para Markdown básico
 * (**negrita**, *cursiva*, `código`) y saltos de línea, evitando asteriscos crudos en pantalla.
 */
export const ChatMessageText: React.FC<ChatMessageTextProps> = ({ text, isUser = false }) => {
  const renderInline = (line: string, lineIdx: number) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return (
              <strong key={i} className="font-semibold">
                {tok.slice(2, -2)}
              </strong>
            )
          }
          if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
            return (
              <em key={i} className="italic">
                {tok.slice(1, -1)}
              </em>
            )
          }
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={i}
                className={`px-1 py-0.5 rounded font-mono text-[11px] ${
                  isUser ? 'bg-blue-800/70 text-white' : 'bg-gray-100 text-blue-800'
                }`}
              >
                {tok.slice(1, -1)}
              </code>
            )
          }
          return <React.Fragment key={i}>{tok}</React.Fragment>
        })}
      </React.Fragment>
    )
  }

  const lines = text.split('\n')
  return (
    <div className="leading-relaxed space-y-1">
      {lines.map((line, idx) =>
        line.trim() === '' ? (
          <div key={idx} className="h-1" />
        ) : (
          <p key={idx}>{renderInline(line, idx)}</p>
        )
      )}
    </div>
  )
}
