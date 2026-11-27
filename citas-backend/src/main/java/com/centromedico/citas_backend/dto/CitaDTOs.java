package com.centromedico.citas_backend.dto;

import com.centromedico.citas_backend.configuracion.FlexibleLocalDateTimeDeserializer;
import com.centromedico.citas_backend.modelo.EstadoCita;
import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class CitaDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AgendarCitaRequest {
        @NotNull(message = "El ID del paciente es obligatorio")
        private Long pacienteId;

        @NotNull(message = "El ID del médico es obligatorio")
        private Long medicoId;

        @NotNull(message = "La fecha y hora de la cita es obligatoria")
        @Future(message = "La cita debe ser programada para una fecha y hora futura")
        @JsonDeserialize(using = FlexibleLocalDateTimeDeserializer.class)
        @JsonFormat(pattern = "yyyy-MM-dd['T'][' ']HH:mm[:ss]")
        private LocalDateTime fechaHoraInicio;

        @NotBlank(message = "El motivo de la consulta es obligatorio")
        @Size(min = 5, max = 500, message = "El motivo debe contener entre 5 y 500 caracteres")
        private String motivo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CancelarCitaRequest {
        @NotBlank(message = "El motivo de cancelación es obligatorio")
        @Size(min = 3, max = 500, message = "El motivo de cancelación debe tener al menos 3 caracteres")
        private String motivoCancelacion;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CambiarEstadoCitaRequest {
        @NotNull(message = "El nuevo estado es obligatorio")
        private EstadoCita nuevoEstado;
        private String motivo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReasignarMedicoRequest {
        @NotNull(message = "El ID del nuevo médico es obligatorio")
        private Long nuevoMedicoId;
        private String motivo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AtenderCitaRequest {
        @NotBlank(message = "Las notas clínicas y diagnóstico son obligatorios al finalizar la atención")
        @Size(min = 5, message = "Las notas deben tener al menos 5 caracteres")
        private String notasDiagnostico;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReprogramarCitaRequest {
        @NotNull(message = "La nueva fecha y hora es obligatoria")
        @Future(message = "La nueva fecha debe ser en el futuro")
        @JsonDeserialize(using = FlexibleLocalDateTimeDeserializer.class)
        @JsonFormat(pattern = "yyyy-MM-dd['T'][' ']HH:mm[:ss]")
        private LocalDateTime nuevaFechaHoraInicio;

        private String motivo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CitaResponse {
        private Long id;
        private String codigoCita;
        private Long pacienteId;
        private String nombrePaciente;
        private String dniPaciente;
        private Long medicoId;
        private String nombreMedico;
        private String especialidad;
        private LocalDateTime fechaHoraInicio;
        private LocalDateTime fechaHoraFin;
        private String motivo;
        private EstadoCita estado;
        private String notasDiagnostico;
        private String motivoCancelacion;
    }
}
