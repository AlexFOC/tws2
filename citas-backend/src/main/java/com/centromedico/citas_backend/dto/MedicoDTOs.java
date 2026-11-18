package com.centromedico.citas_backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;

public class MedicoDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CrearMedicoRequest {
        @NotNull(message = "El ID del usuario es obligatorio")
        private Long usuarioId;

        @NotNull(message = "El ID de la especialidad es obligatorio")
        private Long especialidadId;

        @NotBlank(message = "El número de colegiatura es obligatorio")
        private String numeroColegiatura;

        @Min(value = 10, message = "La duración mínima de cita es de 10 minutos")
        @Max(value = 120, message = "La duración máxima de cita es de 120 minutos")
        @Builder.Default
        private Integer duracionCitaMinutos = 30;

        private String consultorio;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActualizarMedicoRequest {
        @NotNull(message = "El ID de la especialidad es obligatorio")
        private Long especialidadId;

        @Min(value = 10, message = "La duración mínima de cita es de 10 minutos")
        @Max(value = 120, message = "La duración máxima de cita es de 120 minutos")
        private Integer duracionCitaMinutos;

        private String consultorio;
        private Boolean activo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MedicoResponse {
        private Long id;
        private Long usuarioId;
        private String nombreCompleto;
        private String email;
        private Long especialidadId;
        private String nombreEspecialidad;
        private String numeroColegiatura;
        private Integer duracionCitaMinutos;
        private String consultorio;
        private Boolean activo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HorarioRequest {
        @NotNull(message = "El día de la semana es obligatorio")
        private DayOfWeek diaSemana;

        @NotNull(message = "La hora de inicio es obligatoria")
        private LocalTime horaInicio;

        @NotNull(message = "La hora de fin es obligatoria")
        private LocalTime horaFin;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class HorarioResponse {
        private Long id;
        private DayOfWeek diaSemana;
        private LocalTime horaInicio;
        private LocalTime horaFin;
        private Boolean activo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SlotDisponibleResponse {
        private LocalTime horaInicio;
        private LocalTime horaFin;
        private boolean disponible;
    }
}
