import type { CitaResponse } from '../types'

function formatearFechaGoogle(fechaIso: string, minutosDuracion = 30): { inicio: string; fin: string } {
  const inicioDate = new Date(fechaIso)
  // Si la fecha es inválida, fallback a ahora
  const validStart = isNaN(inicioDate.getTime()) ? new Date() : inicioDate
  const finDate = new Date(validStart.getTime() + minutosDuracion * 60 * 1000)

  const toGoogleFormat = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'

  return {
    inicio: toGoogleFormat(validStart),
    fin: toGoogleFormat(finDate)
  }
}

export function generarEnlaceGoogleCalendar(cita: CitaResponse): string {
  const { inicio, fin } = formatearFechaGoogle(cita.fechaHoraInicio)

  const titulo = `Cita Médica: ${cita.especialidad || 'Consulta'} - Dr(a). ${cita.nombreMedico || 'Médico'}`

  const lineasDetalles = [
    `🏥 CENTRO MÉDICO - CITA PROGRAMADA`,
    `----------------------------------------`,
    `📋 Código de Cita: ${cita.codigoCita || 'CIT-' + cita.id}`,
    `👤 Paciente: ${cita.nombrePaciente || 'Paciente'} (DNI: ${cita.dniPaciente || 'N/A'})`,
    `🩺 Médico Especialista: Dr(a). ${cita.nombreMedico || 'N/A'}`,
    `🩺 Especialidad: ${cita.especialidad || 'Medicina General'}`,
    `📌 Motivo de Consulta: ${cita.motivo || 'Consulta médica'}`,
    `🏢 Consultorio: ${cita.nombreMedico ? 'Consultorio asignado' : 'Cons-101'}`,
    `----------------------------------------`,
    `ℹ️ Por favor presentarse 10 minutos antes con su documento de identidad.`
  ]

  const detalles = lineasDetalles.join('\n')
  const ubicacion = `Centro Médico - Consultorio de ${cita.especialidad || 'Atención'}`

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: titulo,
    dates: `${inicio}/${fin}`,
    details: detalles,
    location: ubicacion
  })

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

//genera el ics

export function generarContenidoIcs(citas: CitaResponse | CitaResponse[]): string {
  const listaCitas = Array.isArray(citas) ? citas : [citas]
  const ahoraUtc = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'

  let contenido = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Centro Medico//Sistema Hospitalario//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Centro Médico - Citas'
  ]

  listaCitas.forEach(cita => {
    const { inicio, fin } = formatearFechaGoogle(cita.fechaHoraInicio)
    const uid = `${cita.codigoCita || 'CIT-' + cita.id}-${Date.now()}@centromedico.com`
    const resumen = `Cita Médica: ${cita.especialidad || 'Consulta'} - Dr(a). ${cita.nombreMedico || 'Médico'}`
    const descripcion = `Código: ${cita.codigoCita || cita.id}\\nPaciente: ${cita.nombrePaciente}\\nMotivo: ${cita.motivo || 'Consulta'}\\nEstado: ${cita.estado}`
    const ubicacion = `Centro Médico`

    contenido.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${ahoraUtc}`,
      `DTSTART:${inicio}`,
      `DTEND:${fin}`,
      `SUMMARY:${resumen}`,
      `DESCRIPTION:${descripcion}`,
      `LOCATION:${ubicacion}`,
      `STATUS:${cita.estado === 'CANCELADA' ? 'CANCELLED' : 'CONFIRMED'}`,
      'END:VEVENT'
    )
  })

  contenido.push('END:VCALENDAR')
  return contenido.join('\r\n')
}

//descarga

export function descargarArchivoIcs(cita: CitaResponse): void {
  const contenido = generarContenidoIcs(cita)
  const blob = new Blob([contenido], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `cita-${cita.codigoCita || cita.id}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}


export function descargarAgendaCompletaIcs(citas: CitaResponse[], nombreArchivo = 'agenda-citas.ics'): void {
  if (!citas || citas.length === 0) return
  const contenido = generarContenidoIcs(citas)
  const blob = new Blob([contenido], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
