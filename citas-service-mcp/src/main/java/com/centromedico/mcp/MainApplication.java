package com.centromedico.mcp;

import com.centromedico.mcp.tools.CitaTools;
import com.centromedico.mcp.tools.DashboardTools;
import com.centromedico.mcp.tools.MedicoTools;
import com.centromedico.mcp.tools.PacienteTool;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.method.MethodToolCallbackProvider;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.util.Arrays;
import java.util.List;

/**
 * SERVIDOR MCP - CENTRO MÉDICO (SPRING BOOT + SPRING AI)
 * 
 * Basado en la arquitectura oficial de la plantilla:
 * - Spring Boot 3.4.x
 * - Spring AI Starter MCP Server WebFlux (SSE transport: /mcp/sse, /mcp/message)
 * - Registro central reactivo de @Tool callbacks
 * - Capa activa de defensa contra ataques de Prompt Injection
 */
@SpringBootApplication
public class MainApplication {

    public static void main(String[] args) {
        SpringApplication.run(MainApplication.class, args);
    }

    /**
     * Registro central de Tools para el protocolo MCP.
     * Descubiertas e invocadas por clientes MCP (Claude, OpenAI, LangChain, agentes).
     */
    @Bean
    public List<ToolCallback> mcpTools(
            MedicoTools medicoTools,
            CitaTools citaTools,
            DashboardTools dashboardTools,
            PacienteTool pacienteTool) {
        return Arrays.asList(
            MethodToolCallbackProvider.builder()
                .toolObjects(medicoTools, citaTools, dashboardTools, pacienteTool)
                .build()
                .getToolCallbacks()
        );
    }
}
