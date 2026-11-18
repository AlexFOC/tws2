package com.centromedico.citas_backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public class EspecialidadDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CrearEspecialidadRequest {
        @NotBlank(message = "El nombre de la especialidad es obligatorio")
        @Size(min = 3, max = 100, message = "El nombre debe tener entre 3 y 100 caracteres")
        private String nombre;

        @Size(max = 300, message = "La descripción no puede superar los 300 caracteres")
        private String descripcion;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActualizarEspecialidadRequest {
        @NotBlank(message = "El nombre de la especialidad es obligatorio")
        @Size(min = 3, max = 100, message = "El nombre debe tener entre 3 y 100 caracteres")
        private String nombre;

        @Size(max = 300, message = "La descripción no puede superar los 300 caracteres")
        private String descripcion;

        private Boolean activa;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EspecialidadResponse {
        private Long id;
        private String nombre;
        private String descripcion;
        private Boolean activa;
    }
}
