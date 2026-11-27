package com.centromedico.mcp.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MetricasDashboardDTO {
    private Long totalCitas;
    private Long citasHoy;
    private Long totalMedicos;
    private Long totalPacientes;
    private Double tasaOcupacion;
    private Map<String, Long> citasPorEstado;
}
