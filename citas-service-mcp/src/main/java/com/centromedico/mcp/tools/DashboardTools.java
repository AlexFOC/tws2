package com.centromedico.mcp.tools;

import com.centromedico.mcp.dto.MetricasDashboardDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

/**
 * HERRAMIENTAS MCP: DASHBOARD, MÉTRICAS Y DIAGNÓSTICO
 */
@Service
public class DashboardTools {

    private static final Logger log = LoggerFactory.getLogger(DashboardTools.class);
    private final WebClient webClient;

    public DashboardTools(WebClient webClient) {
        this.webClient = webClient;
    }

    @Tool(
        name = "consultar_metricas_dashboard",
        description = "Obtiene los indicadores clave (KPIs) del centro médico: total de citas, citas del día, total de médicos, total de pacientes y porcentaje de ocupación."
    )
    public MetricasDashboardDTO consultarMetricasDashboard() {
        log.info("[MCP Tool] consultar_metricas_dashboard ejecutado");

        try {
            Map<String, Object> resp = webClient.get()
                    .uri("/dashboard/kpis")
                    .retrieve()
                    .bodyToMono(new ParameterizedTypeReference<Map<String, Object>>() {})
                    .block(Duration.ofSeconds(6));

            if (resp == null) {
                return MetricasDashboardDTO.builder().build();
            }

            @SuppressWarnings("unchecked")
            Map<String, Long> citasPorEstado = (Map<String, Long>) resp.get("citasPorEstado");

            return MetricasDashboardDTO.builder()
                    .totalCitas(resp.get("totalCitas") != null ? ((Number) resp.get("totalCitas")).longValue() : 0L)
                    .citasHoy(resp.get("citasHoy") != null ? ((Number) resp.get("citasHoy")).longValue() : 0L)
                    .totalMedicos(resp.get("totalMedicos") != null ? ((Number) resp.get("totalMedicos")).longValue() : 0L)
                    .totalPacientes(resp.get("totalPacientes") != null ? ((Number) resp.get("totalPacientes")).longValue() : 0L)
                    .tasaOcupacion(resp.get("tasaOcupacion") != null ? ((Number) resp.get("tasaOcupacion")).doubleValue() : 0.0)
                    .citasPorEstado(citasPorEstado)
                    .build();
        } catch (Exception e) {
            log.error("[MCP Tool] Error al obtener métricas del dashboard: {}", e.getMessage());
            throw new RuntimeException("Error consultando métricas del dashboard: " + e.getMessage());
        }
    }

    @Tool(
        name = "verificar_estado",
        description = "Consulta el estado operativo, transporte activo y protocolo del servidor MCP de citas médicas."
    )
    public Map<String, Object> verificarEstado() {
        Map<String, Object> info = new HashMap<>();
        info.put("estado", "OPERATIVO");
        info.put("servicio", "Centro Médico - Servidor MCP");
        info.put("protocolo", "Model Context Protocol (MCP) 2024-11-05");
        info.put("transporte", "SSE (Server-Sent Events) sobre HTTP WebFlux");
        info.put("defensaPromptInjection", "ACTIVA (Pre-LLM Guardrail)");
        info.put("timestamp", System.currentTimeMillis());
        return info;
    }
}
