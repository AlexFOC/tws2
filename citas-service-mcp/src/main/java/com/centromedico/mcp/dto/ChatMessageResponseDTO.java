package com.centromedico.mcp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChatMessageResponseDTO {
    private String respuesta;
    private String herramientaEjecutada;
    private Object resultadoHerramienta;
    private Boolean bloqueadoPorSeguridad;
}
