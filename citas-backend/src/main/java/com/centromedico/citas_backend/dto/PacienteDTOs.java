package com.centromedico.citas_backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

public class PacienteDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CrearPacienteRequest {
        @NotNull(message = "El ID del usuario es obligatorio")
        private Long usuarioId;

        @NotBlank(message = "El DNI o documento es obligatorio")
        @Pattern(regexp = "^[0-9A-Za-z-]{6,20}$", message = "El documento debe tener entre 6 y 20 caracteres alfanuméricos")
        private String dni;

        private String telefono;

        @Past(message = "La fecha de nacimiento debe ser una fecha pasada")
        private LocalDate fechaNacimiento;

        private String direccion;

        private String numeroHistorialClinico;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActualizarPacienteRequest {
        private String telefono;
        private String direccion;
        private LocalDate fechaNacimiento;
        private Boolean activo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PacienteResponse {
        private Long id;
        private Long usuarioId;
        private String nombreCompleto;
        private String email;
        private String dni;
        private String telefono;
        private LocalDate fechaNacimiento;
        private String direccion;
        private String numeroHistorialClinico;
        private Boolean activo;
    }
}
