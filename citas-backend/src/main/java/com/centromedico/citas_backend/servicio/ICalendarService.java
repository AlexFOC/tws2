package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.modelo.CitaMedica;
import com.centromedico.citas_backend.modelo.EstadoCita;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
public class ICalendarService {

        private static final DateTimeFormatter ICS_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");

        // Genera un archivo .ics para una sola cita médica

        public byte[] generarIcsParaCita(CitaMedica cita) {
                return generarIcsParaCitas(List.of(cita), "Centro Médico - Cita " + cita.getCodigoCita());
        }

        // Genera un archivo .ics para una lista de citas médicas (agenda completa)

        public byte[] generarIcsParaCitas(List<CitaMedica> citas, String nombreCalendario) {
                StringBuilder sb = new StringBuilder();
                String ahoraUtc = LocalDateTime.now(ZoneOffset.UTC).format(ICS_DATE_FORMAT);

                sb.append("BEGIN:VCALENDAR\r\n");
                sb.append("VERSION:2.0\r\n");
                sb.append("PRODID:-//Centro Medico//Sistema Hospitalario//ES\r\n");
                sb.append("CALSCALE:GREGORIAN\r\n");
                sb.append("METHOD:PUBLISH\r\n");
                sb.append("X-WR-CALNAME:").append(escaparTextoIcs(nombreCalendario)).append("\r\n");

                for (CitaMedica cita : citas) {
                        String uid = (cita.getCodigoCita() != null ? cita.getCodigoCita() : "CIT-" + cita.getId())
                                        + "@centromedico.com";

                        LocalDateTime inicio = cita.getFechaHoraInicio();
                        LocalDateTime fin = (cita.getFechaHoraFin() != null)
                                        ? cita.getFechaHoraFin()
                                        : inicio.plusMinutes(cita.getMedico() != null
                                                        && cita.getMedico().getDuracionCitaMinutos() != null
                                                                        ? cita.getMedico().getDuracionCitaMinutos()
                                                                        : 30);

                        String inicioUtc = inicio.atZone(ZoneOffset.systemDefault()).withZoneSameInstant(ZoneOffset.UTC)
                                        .format(ICS_DATE_FORMAT);
                        String finUtc = fin.atZone(ZoneOffset.systemDefault()).withZoneSameInstant(ZoneOffset.UTC)
                                        .format(ICS_DATE_FORMAT);

                        String especialidad = cita.getMedico() != null && cita.getMedico().getEspecialidad() != null
                                        ? cita.getMedico().getEspecialidad().getNombre()
                                        : "Consulta Médica";

                        String medicoNombre = cita.getMedico() != null && cita.getMedico().getUsuario() != null
                                        ? cita.getMedico().getUsuario().getNombre() + " "
                                                        + cita.getMedico().getUsuario().getApellido()
                                        : "Médico asignado";

                        String pacienteNombre = cita.getPaciente() != null && cita.getPaciente().getUsuario() != null
                                        ? cita.getPaciente().getUsuario().getNombre() + " "
                                                        + cita.getPaciente().getUsuario().getApellido()
                                        : "Paciente";

                        String consultorio = cita.getMedico() != null && cita.getMedico().getConsultorio() != null
                                        ? cita.getMedico().getConsultorio()
                                        : "Cons-101";

                        String resumen = "Cita Médica: " + especialidad + " - Dr(a). " + medicoNombre;
                        String descripcion = "Código: " + cita.getCodigoCita() + "\\n"
                                        + "Paciente: " + pacienteNombre + "\\n"
                                        + "Especialidad: " + especialidad + "\\n"
                                        + "Consultorio: " + consultorio + "\\n"
                                        + "Motivo: " + (cita.getMotivo() != null ? cita.getMotivo() : "Consulta")
                                        + "\\n"
                                        + "Estado: " + cita.getEstado();

                        String ubicacion = "Centro Médico - Consultorio " + consultorio;
                        String status = (cita.getEstado() == EstadoCita.CANCELADA) ? "CANCELLED" : "CONFIRMED";

                        sb.append("BEGIN:VEVENT\r\n");
                        sb.append("UID:").append(uid).append("\r\n");
                        sb.append("DTSTAMP:").append(ahoraUtc).append("\r\n");
                        sb.append("DTSTART:").append(inicioUtc).append("\r\n");
                        sb.append("DTEND:").append(finUtc).append("\r\n");
                        sb.append("SUMMARY:").append(escaparTextoIcs(resumen)).append("\r\n");
                        sb.append("DESCRIPTION:").append(escaparTextoIcs(descripcion)).append("\r\n");
                        sb.append("LOCATION:").append(escaparTextoIcs(ubicacion)).append("\r\n");
                        sb.append("STATUS:").append(status).append("\r\n");
                        sb.append("END:VEVENT\r\n");
                }

                sb.append("END:VCALENDAR\r\n");
                return sb.toString().getBytes(StandardCharsets.UTF_8);
        }

        private String escaparTextoIcs(String texto) {
                if (texto == null)
                        return "";
                return texto.replace("\\", "\\\\")
                                .replace(",", "\\,")
                                .replace(";", "\\;");
        }
}
