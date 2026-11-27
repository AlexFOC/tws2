package com.centromedico.mcp.tools;

import com.centromedico.mcp.security.PromptDefenseService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;
import java.util.Map;

/**
 * HERRAMIENTAS MCP: GESTIÓN Y CONSULTA DE PACIENTES
 */
@Service
public class PacienteTool {

    private static final Logger log = LoggerFactory.getLogger(PacienteTool.class);
    private final WebClient webClient;
    private final PromptDefenseService promptDefenseService;

    public PacienteTool(WebClient webClient, PromptDefenseService promptDefenseService) {
        this.webClient = webClient;
        this.promptDefenseService = promptDefenseService;
    }

    @Tool(
        name = "consultar_paciente_por_dni",
        description = "Consulta la información médica y personal de un paciente a partir de su número de identificación o DNI."
    )
    public Map<String, Object> consultarPacientePorDni(
            @ToolParam(description = "Número de DNI o documento de identidad del paciente") String dni) {

        log.info("[MCP Tool] consultar_paciente_por_dni - DNI: '{}'", dni);

        if (dni != null) {
            var check = promptDefenseService.analizarEntrada(dni);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'dni' no seguro: " + check.getMotivoBloqueo());
            }
            dni = check.getTextoSanitizado().trim();
        }

        try {
            return webClient.get()
                    .uri("/pacientes/dni/{dni}", dni)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block(Duration.ofSeconds(6));
        } catch (Exception e) {
            log.error("[MCP Tool] Error al consultar paciente por DNI {}: {}", dni, e.getMessage());
            throw new RuntimeException("Paciente no encontrado o error en el servicio: " + e.getMessage());
        }
    }

    @Tool(
        name = "consultar_paciente_por_id",
        description = "Obtiene los detalles del perfil clínico de un paciente dado su identificador único ID."
    )
    public Map<String, Object> consultarPacientePorId(
            @ToolParam(description = "Identificador numérico ID del paciente") Long pacienteId) {

        log.info("[MCP Tool] consultar_paciente_por_id - ID: {}", pacienteId);

        try {
            return webClient.get()
                    .uri("/pacientes/{id}", pacienteId)
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block(Duration.ofSeconds(6));
        } catch (Exception e) {
            log.error("[MCP Tool] Error consultando paciente {}: {}", pacienteId, e.getMessage());
            throw new RuntimeException("Error al consultar paciente: " + e.getMessage());
        }
    }
}
