package com.centromedico.citas_backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public class DashboardDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class KpiResponse {
        // Citas del día
        private long citasHoy;
        private long citasPendientesHoy;
        private long citasAtendidas;
        private long citasCanceladasHoy;

        // Totales del mes actual
        private long citasMes;
        private long citasAtendidasMes;
        private long citasCanceladasMes;

        // Totales globales
        private long totalCitas;
        private long totalMedicosActivos;
        private long totalPacientesActivos;
        private long totalEspecialidades;

        // Métricas de desempeño
        private double tasaOcupacion; // % citas atendidas vs programadas
        private double tasaCancelacion; // % citas canceladas vs totales del mes
        private double tasaNoAsistio;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CitasPorEspecialidadResponse {
        private Long especialidadId;
        private String nombreEspecialidad;
        private long totalCitas;
        private long citasAtendidas;
        private long citasCanceladas;
        private long citasPendientes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CitasPorMedicoResponse {
        private Long medicoId;
        private String nombreMedico;
        private String especialidad;
        private long totalCitas;
        private long citasAtendidas;
        private long citasCanceladas;
        private double tasaAsistencia;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CitasPorDiaResponse {
        private LocalDate fecha;
        private long totalCitas;
        private long citasAtendidas;
        private long citasCanceladas;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HorasPicoResponse {
        private String franjaHoraria; // "08:00 - 09:00"
        private long totalCitas;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResumenDashboardResponse {
        private KpiResponse kpis;
        private List<CitasPorEspecialidadResponse> citasPorEspecialidad;
        private List<CitasPorMedicoResponse> topMedicos;
        private List<CitasPorDiaResponse> citasUltimosMeses;
        private List<HorasPicoResponse> horasPico;
        private EstadoOperativoBackendResponse estadoOperativo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EstadoOperativoBackendResponse {
        private String estadoGeneral;
        private String baseDatosEstado;
        private String baseDatosMotor;
        private long memoriaJvmUsadaMb;
        private long memoriaJvmMaxMb;
        private double porcentajeMemoriaUsada;
        private int hilosJvmActivos;
        private long uptimeSegundos;
        private String tiempoActivoFormateado;
        private String versionJava;
        private String versionSpringBoot;
        private int totalErroresControlados;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ErrorLogDTO {
        private String timestamp;
        private int status;
        private String error;
        private String path;
        private String mensaje;
    }
}
