package com.lhia.mcp.tools;

import com.lhia.mcp.dto.ExampleResponseDTO;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

/**
 * SERVICIO DE HERRAMIENTAS (TOOLS) MCP
 * 
 * En este archivo se definen las funciones que el Agente de IA puede invocar.
 * Cada método público anotado con @Tool es descubierto y anunciado en el handshake MCP.
 */
@Service
public class ExampleTools {

    /**
     * Ejemplo 1: Tool básica con retorno de texto simple.
     * 
     * @param nombre Nombre del usuario a saludar.
     * @param idioma Código de idioma ("es" para español, "en" para inglés).
     * @return Mensaje de saludo en formato texto.
     */
    @Tool(
        name = "saludar_usuario",
        description = "Genera un saludo personalizado para un usuario dado su nombre y opcionalmente su idioma (es o en)."
    )
    public String saludarUsuario(
            @ToolParam(description = "Nombre de la persona a saludar") String nombre,
            @ToolParam(description = "Código de idioma: 'es' para español, 'en' para inglés", required = false) String idioma) {
        
        if ("en".equalsIgnoreCase(idioma)) {
            return "Hello, " + nombre + "! Welcome to the MCP Server.";
        }
        return "¡Hola, " + nombre + "! Bienvenido al Servidor MCP.";
    }

    /**
     * Ejemplo 2: Tool con lógica de cálculo y retorno de objeto estructurado (JSON).
     * 
     * @param monto Monto numérico de la transacción.
     * @param tipoCliente Categoría del cliente (VIP, REGULAR, NUEVO).
     * @return DTO con el cálculo detallado que el LLM puede leer fácilmente.
     */
    @Tool(
        name = "calcular_descuento",
        description = "Calcula el descuento aplicable a una compra según el tipo de cliente (VIP: 20%, REGULAR: 10%, NUEVO: 5%) y el monto original."
    )
    public ExampleResponseDTO calcularDescuento(
            @ToolParam(description = "Monto original de la compra en formato numérico") Double monto,
            @ToolParam(description = "Categoría del cliente: VIP, REGULAR o NUEVO") String tipoCliente) {
        
        double porcentaje;
        if ("VIP".equalsIgnoreCase(tipoCliente)) {
            porcentaje = 0.20;
        } else if ("REGULAR".equalsIgnoreCase(tipoCliente)) {
            porcentaje = 0.10;
        } else {
            porcentaje = 0.05;
        }

        double valorDescuento = monto * porcentaje;
        double totalFinal = monto - valorDescuento;

        return ExampleResponseDTO.builder()
                .montoOriginal(monto)
                .porcentajeDescuento(porcentaje * 100)
                .valorDescuento(valorDescuento)
                .totalFinal(totalFinal)
                .mensaje("Descuento del " + (porcentaje * 100) + "% aplicado satisfactoriamente para cliente " + tipoCliente)
                .build();
    }

    /**
     * Ejemplo 3: Tool de diagnóstico / estado operativo sin parámetros.
     * 
     * @return Mapa clave-valor con datos de salud y capacidades activas.
     */
    @Tool(
        name = "verificar_estado",
        description = "Consulta el estado operativo, transporte y protocolo activo del servidor MCP."
    )
    public Map<String, Object> verificarEstado() {
        Map<String, Object> info = new HashMap<>();
        info.put("estado", "OPERATIVO");
        info.put("protocolo", "Model Context Protocol (MCP)");
        info.put("transporte", "SSE (Server-Sent Events)");
        info.put("timestamp", System.currentTimeMillis());
        return info;
    }
}
