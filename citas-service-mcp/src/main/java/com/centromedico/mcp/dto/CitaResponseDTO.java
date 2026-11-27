package com.centromedico.mcp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CitaResponseDTO {
    private Long id;
    private String codigoCita;
    private String medico;
    private String especialidad;
    private String paciente;
    private String fechaHora;
    private String estado;
    private String motivo;
    private String mensaje;
}
