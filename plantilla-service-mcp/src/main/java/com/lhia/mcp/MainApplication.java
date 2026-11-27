package com.lhia.mcp;

import com.lhia.mcp.tools.ExampleTools;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.method.MethodToolCallbackProvider;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.util.Arrays;
import java.util.List;

/**
 * PUNTO DE ENTRADA - SERVIDOR MCP (Model Context Protocol)
 * 
 * Expone herramientas (tools) a clientes y agentes de IA (Anthropic Claude, OpenAI, LangChain, etc.)
 * a través de un canal reactivo SSE (Server-Sent Events) y llamadas JSON-RPC.
 */
@SpringBootApplication
public class MainApplication {

    public static void main(String[] args) {
        SpringApplication.run(MainApplication.class, args);
    }

    /**
     * Registro central de Tools para el protocolo MCP.
     * 
     * Para registrar nuevas herramientas:
     * 1. Crea una clase Service o Component con métodos anotados con @Tool.
     * 2. Inyéctala en este método.
     * 3. Pásala al builder de MethodToolCallbackProvider.toolObjects(...).
     */
    @Bean
    public List<ToolCallback> mcpTools(ExampleTools exampleTools) {
        return Arrays.asList(
            MethodToolCallbackProvider.builder()
                .toolObjects(exampleTools)
                .build()
                .getToolCallbacks()
        );
    }
}
