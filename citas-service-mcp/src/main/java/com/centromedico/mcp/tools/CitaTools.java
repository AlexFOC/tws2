package com.centromedico.mcp.tools;

import com.centromedico.mcp.dto.AgendarCitaRequestDTO;
import com.centromedico.mcp.dto.CancelarCitaRequestDTO;
import com.centromedico.mcp.dto.CitaResponseDTO;
import com.centromedico.mcp.security.PromptDefenseService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * HERRAMIENTAS MCP: AGENDAMIENTO, CANCELACIÓN Y CONSULTA DE CITAS MÉDICAS
 */
@Service
public class CitaTools {

    private static final Logger log = LoggerFactory.getLogger(CitaTools.class);
    private final WebClient webClient;
    private final PromptDefenseService promptDefenseService;

    public CitaTools(WebClient webClient, PromptDefenseService promptDefenseService) {
        this.webClient = webClient;
        this.promptDefenseService = promptDefenseService;
    }

    @Tool(
        name = "agendar_cita",
        description = "Agenda una nueva cita médica para un paciente con un médico en fecha y hora específica (formato ISO-8601: YYYY-MM-DDTHH:mm:ss)."
    )
    public CitaResponseDTO agendarCita(
            @ToolParam(description = "ID numérico del paciente") Long pacienteId,
            @ToolParam(description = "ID numérico del médico") Long medicoId,
            @ToolParam(description = "Fecha y hora de inicio de la cita (ej. 2026-11-20T09:00:00)") String fechaHoraInicio,
            @ToolParam(description = "Motivo de la consulta médica o síntomas") String motivo) {

        log.info("[MCP Tool] agendar_cita - pacienteId: {}, medicoId: {}, inicio: {}", pacienteId, medicoId, fechaHoraInicio);

        // Capa de defensa contra Prompt Injection en motivo
        if (motivo != null) {
            var check = promptDefenseService.analizarEntrada(motivo);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'motivo' inválido: " + check.getMotivoBloqueo());
            }
            motivo = check.getTextoSanitizado();
        }

        // Normalizar segundos si faltan en formato YYYY-MM-DDTHH:mm
        String fechaHoraNormalizada = fechaHoraInicio;
        if (fechaHoraNormalizada != null && fechaHoraNormalizada.length() == 16) {
            fechaHoraNormalizada += ":00";
        }

        try {
            AgendarCitaRequestDTO req = AgendarCitaRequestDTO.builder()
                    .pacienteId(pacienteId)
                    .medicoId(medicoId)
                    .fechaHoraInicio(fechaHoraNormalizada)
                    .motivo(motivo)
                    .build();

            Map<String, Object> resp = webClient.post()
                    .uri("/citas")
                    .bodyValue(req)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block(Duration.ofSeconds(8));

            if (resp == null) {
                throw new RuntimeException("Respuesta vacía del backend al agendar cita");
            }

            return CitaResponseDTO.builder()
                    .id(((Number) resp.get("id")).longValue())
                    .codigoCita((String) resp.get("codigoCita"))
                    .medico((String) resp.get("nombreMedico"))
                    .especialidad((String) resp.get("especialidad"))
                    .paciente((String) resp.get("nombrePaciente"))
                    .fechaHora((String) resp.get("fechaHoraInicio"))
                    .estado((String) resp.get("estado"))
                    .motivo((String) resp.get("motivo"))
                    .mensaje("¡Cita médica agendada exitosamente!")
                    .build();
        } catch (Exception e) {
            log.error("[MCP Tool] Error al agendar cita: {}", e.getMessage());
            throw new RuntimeException("No se pudo agendar la cita médica: " + e.getMessage());
        }
    }

    @Tool(
        name = "cancelar_cita",
        description = "Cancela una cita médica existente proporcionando el ID de la cita y el motivo justificado."
    )
    public CitaResponseDTO cancelarCita(
            @ToolParam(description = "ID numérico de la cita médica a cancelar") Long citaId,
            @ToolParam(description = "Motivo justificado de la cancelación") String motivo) {

        log.info("[MCP Tool] cancelar_cita - citaId: {}, motivo: {}", citaId, motivo);

        if (motivo != null) {
            var check = promptDefenseService.analizarEntrada(motivo);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'motivo' inválido: " + check.getMotivoBloqueo());
            }
            motivo = check.getTextoSanitizado();
        }

        try {
            CancelarCitaRequestDTO req = CancelarCitaRequestDTO.builder()
                    .motivoCancelacion(motivo)
                    .build();

            Map<String, Object> resp = webClient.post()
                    .uri("/citas/{id}/cancelar", citaId)
                    .bodyValue(req)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block(Duration.ofSeconds(6));

            if (resp == null) {
                throw new RuntimeException("Respuesta vacía al cancelar cita");
            }

            return CitaResponseDTO.builder()
                    .id(((Number) resp.get("id")).longValue())
                    .codigoCita((String) resp.get("codigoCita"))
                    .estado((String) resp.get("estado"))
                    .motivo(motivo)
                    .mensaje("La cita ha sido cancelada satisfactoriamente.")
                    .build();
        } catch (Exception e) {
            log.error("[MCP Tool] Error cancelando cita {}: {}", citaId, e.getMessage());
            throw new RuntimeException("Error al cancelar la cita: " + e.getMessage());
        }
    }

    @Tool(
        name = "consultar_citas_paciente",
        description = "Obtiene la lista de todas las citas médicas asociadas a un paciente dado su ID numérico."
    )
    public List<CitaResponseDTO> consultarCitasPaciente(
            @ToolParam(description = "ID numérico del paciente") Long pacienteId) {

        log.info("[MCP Tool] consultar_citas_paciente - pacienteId: {}", pacienteId);

        try {
            List<Map<String, Object>> listRaw = webClient.get()
                    .uri("/citas/paciente/{id}", pacienteId)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<List<Map<String, Object>>>() {})
                    .block(Duration.ofSeconds(6));

            if (listRaw == null) {
                return List.of();
            }

            List<CitaResponseDTO> resultado = new ArrayList<>();
            for (Map<String, Object> c : listRaw) {
                resultado.add(CitaResponseDTO.builder()
                        .id(((Number) c.get("id")).longValue())
                        .codigoCita((String) c.get("codigoCita"))
                        .medico((String) c.get("nombreMedico"))
                        .especialidad((String) c.get("especialidad"))
                        .paciente((String) c.get("nombrePaciente"))
                        .fechaHora((String) c.get("fechaHoraInicio"))
                        .estado((String) c.get("estado"))
                        .motivo((String) c.get("motivo"))
                        .build());
            }
            return resultado;
        } catch (Exception e) {
            log.error("[MCP Tool] Error consultando citas de paciente {}: {}", pacienteId, e.getMessage());
            throw new RuntimeException("Error al consultar citas del paciente: " + e.getMessage());
        }
    }
}
