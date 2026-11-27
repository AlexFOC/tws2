package com.centromedico.mcp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DoctorDTO {
    private Long id;
    private String nombre;
    private String especialidad;
    private String consultorio;
    private Integer duracionCitaMinutos;
}
