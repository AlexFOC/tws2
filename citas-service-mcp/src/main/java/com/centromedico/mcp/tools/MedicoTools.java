package com.centromedico.mcp.tools;

import com.centromedico.mcp.dto.DisponibilidadDTO;
import com.centromedico.mcp.dto.DoctorDTO;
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
 * HERRAMIENTAS MCP: GESTIÓN DE MÉDICOS Y DISPONIBILIDAD
 * Anunciadas automáticamente al cliente MCP para búsqueda médica.
 */
@Service
public class MedicoTools {

    private static final Logger log = LoggerFactory.getLogger(MedicoTools.class);
    private final WebClient webClient;
    private final PromptDefenseService promptDefenseService;

    public MedicoTools(WebClient webClient, PromptDefenseService promptDefenseService) {
        this.webClient = webClient;
        this.promptDefenseService = promptDefenseService;
    }

    @Tool(
        name = "buscar_medicos",
        description = "Busca médicos activos por especialidad médica (ej. Cardiología, Pediatría, Medicina General, Dermatología) o por nombre."
    )
    public List<DoctorDTO> buscarMedicos(
            @ToolParam(description = "Especialidad médica a filtrar (opcional)", required = false) String especialidad,
            @ToolParam(description = "Nombre o apellido del médico a buscar (opcional)", required = false) String nombre) {

        log.info("[MCP Tool] buscar_medicos - especialidad: '{}', nombre: '{}'", especialidad, nombre);

        // Validación de seguridad en parámetros de texto
        if (especialidad != null) {
            var check = promptDefenseService.analizarEntrada(especialidad);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'especialidad' no seguro: " + check.getMotivoBloqueo());
            }
            especialidad = check.getTextoSanitizado();
        }

        if (nombre != null) {
            var check = promptDefenseService.analizarEntrada(nombre);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'nombre' no seguro: " + check.getMotivoBloqueo());
            }
            nombre = check.getTextoSanitizado();
        }

        try {
            List<Map<String, Object>> medicosRaw = webClient.get()
                    .uri("/medicos")
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<List<Map<String, Object>>>() {})
                    .block(Duration.ofSeconds(6));

            if (medicosRaw == null) {
                return List.of();
            }

            List<DoctorDTO> resultado = new ArrayList<>();
            String finalEspecialidad = especialidad != null ? normalizarTexto(especialidad) : null;
            String finalNombre = nombre != null ? normalizarTexto(nombre) : null;

            for (Map<String, Object> m : medicosRaw) {
                String esp = (String) m.get("nombreEspecialidad");
                String nom = (String) m.get("nombreCompleto");

                boolean coincideEsp = (finalEspecialidad == null) || (esp != null && normalizarTexto(esp).contains(finalEspecialidad));
                boolean coincideNom = (finalNombre == null) || (nom != null && normalizarTexto(nom).contains(finalNombre));

                if (coincideEsp && coincideNom) {
                    resultado.add(DoctorDTO.builder()
                            .id(((Number) m.get("id")).longValue())
                            .nombre(nom)
                            .especialidad(esp)
                            .consultorio((String) m.get("consultorio"))
                            .duracionCitaMinutos(m.get("duracionCitaMinutos") != null ? ((Number) m.get("duracionCitaMinutos")).intValue() : 30)
                            .build());
                }
            }
            return resultado;
        } catch (Exception e) {
            log.error("[MCP Tool] Error al consultar médicos desde backend: {}", e.getMessage());
            throw new RuntimeException("Error al comunicarse con el backend médico: " + e.getMessage());
        }
    }

    private static String normalizarTexto(String s) {
        if (s == null) return "";
        return java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase();
    }

    @Tool(
        name = "consultar_disponibilidad",
        description = "Consulta los turnos y horarios de atención disponibles de un médico específico en una fecha (formato YYYY-MM-DD)."
    )
    public DisponibilidadDTO consultarDisponibilidad(
            @ToolParam(description = "ID numérico único del médico") Long medicoId,
            @ToolParam(description = "Fecha a consultar en formato YYYY-MM-DD") String fecha) {

        log.info("[MCP Tool] consultar_disponibilidad - medicoId: {}, fecha: {}", medicoId, fecha);

        if (fecha != null) {
            var check = promptDefenseService.analizarEntrada(fecha);
            if (!check.isSeguro()) {
                throw new IllegalArgumentException("Parámetro 'fecha' no seguro: " + check.getMotivoBloqueo());
            }
        }

        try {
            List<Map<String, Object>> slotsRaw = webClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/medicos/{id}/disponibilidad")
                            .queryParam("fecha", fecha)
                            .build(medicoId))
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<List<Map<String, Object>>>() {})
                    .block(Duration.ofSeconds(6));

            if (slotsRaw == null) {
                return DisponibilidadDTO.builder()
                        .medicoId(medicoId)
                        .fecha(fecha)
                        .turnosDisponibles(List.of())
                        .turnosOcupados(0)
                        .build();
            }

            List<DisponibilidadDTO.SlotTurnoDTO> disponibles = new ArrayList<>();
            int ocupados = 0;

            for (Map<String, Object> slot : slotsRaw) {
                Boolean isDisp = (Boolean) slot.get("disponible");
                String hInicio = (String) slot.get("horaInicio");
                String hFin = (String) slot.get("horaFin");

                if (Boolean.TRUE.equals(isDisp)) {
                    disponibles.add(DisponibilidadDTO.SlotTurnoDTO.builder()
                            .horaInicio(hInicio)
                            .horaFin(hFin)
                            .disponible(true)
                            .build());
                } else {
                    ocupados++;
                }
            }

            return DisponibilidadDTO.builder()
                    .medicoId(medicoId)
                    .fecha(fecha)
                    .turnosDisponibles(disponibles)
                    .turnosOcupados(ocupados)
                    .build();
        } catch (Exception e) {
            log.error("[MCP Tool] Error consultando turnos para medico {}: {}", medicoId, e.getMessage());
            throw new RuntimeException("Error al consultar turnos disponibles: " + e.getMessage());
        }
    }
}
