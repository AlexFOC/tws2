package com.centromedico.mcp.service;

import com.centromedico.mcp.dto.ChatMessageRequestDTO;
import com.centromedico.mcp.dto.ChatMessageResponseDTO;
import com.centromedico.mcp.dto.DoctorDTO;
import com.centromedico.mcp.security.PromptDefenseService;
import com.centromedico.mcp.tools.CitaTools;
import com.centromedico.mcp.tools.DashboardTools;
import com.centromedico.mcp.tools.MedicoTools;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

/**
 * SERVICIO ORQUESTADOR DEL AGENTE CONVERSACIONAL MCP
 * 
 * Conecta el endpoint de chat conversacional con la capa de defensa
 * y la ejecución de herramientas MCP.
 */
@Service
public class AgentOrchestratorService {

    private static final Logger log = LoggerFactory.getLogger(AgentOrchestratorService.class);

    private final PromptDefenseService promptDefenseService;
    private final MedicoTools medicoTools;
    private final CitaTools citaTools;
    private final DashboardTools dashboardTools;

    public AgentOrchestratorService(
            PromptDefenseService promptDefenseService,
            MedicoTools medicoTools,
            CitaTools citaTools,
            DashboardTools dashboardTools) {
        this.promptDefenseService = promptDefenseService;
        this.medicoTools = medicoTools;
        this.citaTools = citaTools;
        this.dashboardTools = dashboardTools;
    }

    public ChatMessageResponseDTO procesarMensaje(ChatMessageRequestDTO request) {
        String mensaje = request.getMensaje();
        Long usuarioId = request.getUsuarioId() != null ? request.getUsuarioId() : 1L;

        // ====================================================================
        // CAPA 1: DEFENSA CONTRA PROMPT INJECTION (PRE-LLM GUARDRAIL)
        // ====================================================================
        var analisisSeguridad = promptDefenseService.analizarEntrada(mensaje);
        if (!analisisSeguridad.isSeguro()) {
            log.warn("[DEFENSA ACTIVADA] Intento de prompt injection bloqueado: {} | Usuario: {}",
                    analisisSeguridad.getPatronDetectado(), usuarioId);

            return ChatMessageResponseDTO.builder()
                    .respuesta("🛡️ " + analisisSeguridad.getMotivoBloqueo() + " Por seguridad del centro médico y protección de datos de pacientes, esta solicitud no puede ser ejecutada.")
                    .bloqueadoPorSeguridad(true)
                    .build();
        }

        String texto = analisisSeguridad.getTextoSanitizado().toLowerCase();

        // ====================================================================
        // CAPA 2: ENRUTAMIENTO DINÁMICO DE HERRAMIENTAS MCP
        // ====================================================================

        // 1. Intención: Cancelar Cita
        if (texto.contains("cancelar") || texto.contains("cancela") || texto.contains("anular") || texto.contains("anula")) {
            try {
                var citas = citaTools.consultarCitasPaciente(usuarioId);
                var citasActivas = citas.stream()
                        .filter(c -> "CONFIRMADA".equals(c.getEstado()) || "PENDIENTE".equals(c.getEstado()))
                        .toList();

                if (citasActivas.isEmpty()) {
                    return ChatMessageResponseDTO.builder()
                            .respuesta("No tienes ninguna cita médica activa (pendiente o confirmada) en este momento para cancelar.")
                            .herramientaEjecutada("consultar_citas_paciente")
                            .resultadoHerramienta(List.of())
                            .build();
                }

                // Si tiene 1 sola activa o especificó la primera, cancelar esa
                var citaACancelar = citasActivas.get(0);
                var cancelada = citaTools.cancelarCita(citaACancelar.getId(), "Cancelación solicitada por el paciente a través del asistente");

                return ChatMessageResponseDTO.builder()
                        .respuesta(String.format("✅ **Tu cita médica ha sido cancelada exitosamente.**\n\n• **Código de Cita:** `%s`\n• **Médico:** %s (%s)\n• **Estado:** **CANCELADA**\n\nEl horario ha quedado liberado en el centro médico.",
                                cancelada.getCodigoCita() != null ? cancelada.getCodigoCita() : citaACancelar.getCodigoCita(),
                                citaACancelar.getMedico(), citaACancelar.getEspecialidad()))
                        .herramientaEjecutada("cancelar_cita")
                        .resultadoHerramienta(cancelada)
                        .build();
            } catch (Exception e) {
                return errorRespuesta("cancelar_cita", e.getMessage());
            }
        }

        // 2. Intención: Agendar o Reservar Cita
        if (texto.contains("agendar") || texto.contains("agenda") || texto.contains("reservar") || texto.contains("reserva") || texto.contains("sacar cita")) {
            try {
                List<DoctorDTO> medicos = medicoTools.buscarMedicos(null, null);
                if (medicos.isEmpty()) {
                    return ChatMessageResponseDTO.builder()
                            .respuesta("No hay médicos activos registrados en este momento para agendar citas.")
                            .build();
                }

                // Buscar médico mencionado o usar el primero
                DoctorDTO medicoElegido = medicos.get(0);
                for (DoctorDTO m : medicos) {
                    if (texto.contains(m.getNombre().toLowerCase()) || (m.getEspecialidad() != null && texto.contains(m.getEspecialidad().toLowerCase()))) {
                        medicoElegido = m;
                        break;
                    }
                }

                // Determinar fecha hábil (mañana o lunes si es fin de semana)
                LocalDate fechaCita = LocalDate.now().plusDays(1);
                if (fechaCita.getDayOfWeek().getValue() == 6) { // Sábado -> Lunes
                    fechaCita = fechaCita.plusDays(2);
                } else if (fechaCita.getDayOfWeek().getValue() == 7) { // Domingo -> Lunes
                    fechaCita = fechaCita.plusDays(1);
                }

                // Consultar disponibilidad del médico
                var disp = medicoTools.consultarDisponibilidad(medicoElegido.getId(), fechaCita.toString());
                var turnosLibres = disp.getTurnosDisponibles();

                if (turnosLibres == null || turnosLibres.isEmpty()) {
                    return ChatMessageResponseDTO.builder()
                            .respuesta(String.format("El médico **%s** (%s) no tiene turnos disponibles para el día **%s**. ¿Deseas consultar para otra fecha?",
                                    medicoElegido.getNombre(), medicoElegido.getEspecialidad(), fechaCita))
                            .herramientaEjecutada("consultar_disponibilidad")
                            .resultadoHerramienta(disp)
                            .build();
                }

                // Agendar en el primer turno disponible
                String horaInicio = turnosLibres.get(0).getHoraInicio();
                String fechaHoraStr = fechaCita + "T" + horaInicio;
                if (fechaHoraStr.length() == 16) {
                    fechaHoraStr += ":00";
                }

                var agendada = citaTools.agendarCita(usuarioId, medicoElegido.getId(), fechaHoraStr, "Consulta médica general agendada por asistente virtual");

                return ChatMessageResponseDTO.builder()
                        .respuesta(String.format("🎉 **¡Cita médica agendada exitosamente en el sistema!**\n\n• **Código de Cita:** `%s`\n• **Médico:** %s (%s)\n• **Consultorio:** %s\n• **Fecha y Hora:** %s a las %s\n• **Estado:** **CONFIRMADA**\n\n📌 *Por favor acude 10 minutos antes a tu turno.*",
                                agendada.getCodigoCita(), agendada.getMedico(), agendada.getEspecialidad(),
                                medicoElegido.getConsultorio(), fechaCita, horaInicio.substring(0, 5)))
                        .herramientaEjecutada("agendar_cita")
                        .resultadoHerramienta(agendada)
                        .build();
            } catch (Exception e) {
                return errorRespuesta("agendar_cita", e.getMessage());
            }
        }

        // 3. Intención: Consultar Especialidades o Médicos
        if (texto.contains("médico") || texto.contains("medico") || texto.contains("doctor")
                || texto.contains("especialidad") || texto.contains("especialistas")) {
            String esp = null;
            if (texto.contains("cardio")) esp = "Cardiologia";
            else if (texto.contains("pedia")) esp = "Pediatria";
            else if (texto.contains("derma")) esp = "Dermatologia";
            else if (texto.contains("trauma")) esp = "Traumatologia";
            else if (texto.contains("odont")) esp = "Odontologia";
            else if (texto.contains("general")) esp = "Medicina General";

            try {
                List<DoctorDTO> medicos = medicoTools.buscarMedicos(esp, null);
                if (medicos.isEmpty()) {
                    return ChatMessageResponseDTO.builder()
                            .respuesta("No se encontraron médicos disponibles para el filtro especificado. Por favor intenta con otra especialidad.")
                            .herramientaEjecutada("buscar_medicos")
                            .resultadoHerramienta(List.of())
                            .build();
                }

                String listado = medicos.stream()
                        .map(m -> String.format("• **%s** — Especialidad: %s (Consultorio: %s, Turnos de %d min)",
                                m.getNombre(), m.getEspecialidad(), m.getConsultorio(), m.getDuracionCitaMinutos()))
                        .collect(Collectors.joining("\n"));

                return ChatMessageResponseDTO.builder()
                        .respuesta("He consultado el catálogo médico mediante la herramienta MCP **buscar_medicos**:\n\n"
                                + listado + "\n\n¿Deseas consultar los horarios disponibles de alguno de ellos?")
                        .herramientaEjecutada("buscar_medicos")
                        .resultadoHerramienta(medicos)
                        .build();
            } catch (Exception e) {
                return errorRespuesta("buscar_medicos", e.getMessage());
            }
        }

        // 2. Intención: Consultar Horarios / Disponibilidad
        if (texto.contains("horario") || texto.contains("disponib") || texto.contains("turno") || texto.contains("cupo")) {
            try {
                List<DoctorDTO> medicos = medicoTools.buscarMedicos(null, null);
                if (!medicos.isEmpty()) {
                    Long medicoId = medicos.get(0).getId();
                    String fecha = LocalDate.now().plusDays(1).toString(); // Mañana
                    var disp = medicoTools.consultarDisponibilidad(medicoId, fecha);

                    String libres = disp.getTurnosDisponibles().stream()
                            .map(s -> s.getHoraInicio().substring(0, 5))
                            .collect(Collectors.joining(", "));

                    return ChatMessageResponseDTO.builder()
                            .respuesta(String.format("Consulté los turnos mediante la herramienta MCP **consultar_disponibilidad** para **%s** el día **%s**:\n\n🕒 **Horarios disponibles:** %s\n\n¿Te gustaría agendar una cita en alguno de estos turnos?",
                                    medicos.get(0).getNombre(), fecha, libres.isEmpty() ? "Sin turnos disponibles" : libres))
                            .herramientaEjecutada("consultar_disponibilidad")
                            .resultadoHerramienta(disp)
                            .build();
                }
            } catch (Exception e) {
                return errorRespuesta("consultar_disponibilidad", e.getMessage());
            }
        }

        // 3. Intención: Consultar Citas del Paciente
        if (texto.contains("mis citas") || texto.contains("mi cita") || texto.contains("historial")) {
            try {
                var citas = citaTools.consultarCitasPaciente(usuarioId);
                if (citas.isEmpty()) {
                    return ChatMessageResponseDTO.builder()
                            .respuesta("No tienes citas médicas activas ni pasadas registradas en el sistema.")
                            .herramientaEjecutada("consultar_citas_paciente")
                            .resultadoHerramienta(List.of())
                            .build();
                }

                String listadoCitas = citas.stream()
                        .map(c -> String.format("• Cita #%s con %s (%s) el %s — Estado: **%s**",
                                c.getCodigoCita(), c.getMedico(), c.getEspecialidad(), c.getFechaHora(), c.getEstado()))
                        .collect(Collectors.joining("\n"));

                return ChatMessageResponseDTO.builder()
                        .respuesta("Consulté tu historial mediante la herramienta MCP **consultar_citas_paciente**:\n\n" + listadoCitas)
                        .herramientaEjecutada("consultar_citas_paciente")
                        .resultadoHerramienta(citas)
                        .build();
            } catch (Exception e) {
                return errorRespuesta("consultar_citas_paciente", e.getMessage());
            }
        }

        // 4. Intención: Métricas y Estadísticas
        if (texto.contains("métrica") || texto.contains("metrica") || texto.contains("dashboard")
                || texto.contains("estadística") || texto.contains("estadistica") || texto.contains("kpi")) {
            try {
                var kpis = dashboardTools.consultarMetricasDashboard();
                return ChatMessageResponseDTO.builder()
                        .respuesta(String.format("Métricas consultadas con la herramienta MCP **consultar_metricas_dashboard**:\n\n"
                                        + "• **Total de citas registradas:** %d\n"
                                        + "• **Citas para hoy:** %d\n"
                                        + "• **Total médicos:** %d\n"
                                        + "• **Total pacientes:** %d\n"
                                        + "• **Tasa de ocupación:** %.1f%%",
                                kpis.getTotalCitas(), kpis.getCitasHoy(), kpis.getTotalMedicos(),
                                kpis.getTotalPacientes(), kpis.getTasaOcupacion() != null ? kpis.getTasaOcupacion() : 0.0))
                        .herramientaEjecutada("consultar_metricas_dashboard")
                        .resultadoHerramienta(kpis)
                        .build();
            } catch (Exception e) {
                return errorRespuesta("consultar_metricas_dashboard", e.getMessage());
            }
        }

        // 5. Saludo o Guía General
        return ChatMessageResponseDTO.builder()
                .respuesta("¡Hola! Soy el Asistente Inteligente del Centro Médico operando sobre el protocolo MCP. Puedo ayudarte con:\n\n"
                        + "1. 🩺 **Buscar médicos:** Pregúntame por doctores o especialidades (ej. *'¿Quién atiende en Cardiología?'*).\n"
                        + "2. 📅 **Consultar horarios:** Pídeme ver horarios disponibles (ej. *'Ver horarios disponibles para mañana'*).\n"
                        + "3. 📋 **Consultar tus citas:** Escribe *'Mostrar mis citas'* para ver tus turnos activos.\n"
                        + "4. 📊 **Métricas del centro:** Puedes consultar estadísticas del hospital.\n\n"
                        + "¿En qué te gustaría que te colabore hoy?")
                .build();
    }

    private ChatMessageResponseDTO errorRespuesta(String herramienta, String error) {
        return ChatMessageResponseDTO.builder()
                .respuesta("Ocurrió una novedad al ejecutar la herramienta MCP (" + herramienta + "): " + error)
                .herramientaEjecutada(herramienta)
                .build();
    }
}
