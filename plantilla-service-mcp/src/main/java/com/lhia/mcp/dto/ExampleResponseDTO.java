package com.lhia.mcp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO de ejemplo para retornar respuestas estructuradas al Agente de IA.
 * Spring AI serializará automáticamente este objeto a JSON en la respuesta MCP.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExampleResponseDTO {
    private Double montoOriginal;
    private Double porcentajeDescuento;
    private Double valorDescuento;
    private Double totalFinal;
    private String mensaje;
}
