package com.centromedico.citas_backend.dto;

import com.centromedico.citas_backend.modelo.Rol;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class UsuarioDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UsuarioResponse {
        private Long id;
        private String nombre;
        private String apellido;
        private String nombreCompleto;
        private String email;
        private Rol rol;
        private Boolean activo;
        private LocalDateTime fechaCreacion;
        private LocalDateTime fechaModificacion;

        // Perfil vinculado (si aplica)
        private PerfilMedicoResumen perfilMedico;
        private PerfilPacienteResumen perfilPaciente;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PerfilMedicoResumen {
        private Long medicoId;
        private Long especialidadId;
        private String nombreEspecialidad;
        private String numeroColegiatura;
        private String consultorio;
        private Integer duracionCitaMinutos;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PerfilPacienteResumen {
        private Long pacienteId;
        private String dni;
        private String numeroHistorialClinico;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CrearUsuarioAdminRequest {
        @NotBlank(message = "El nombre es obligatorio")
        @Size(min = 2, max = 100)
        private String nombre;

        @NotBlank(message = "El apellido es obligatorio")
        @Size(min = 2, max = 100)
        private String apellido;

        @NotBlank(message = "El email es obligatorio")
        @Email(message = "Email no válido")
        private String email;

        @NotBlank(message = "La contraseña es obligatoria")
        @Size(min = 6, max = 50)
        private String password;

        @NotNull(message = "El rol es obligatorio")
        private Rol rol;

        @Builder.Default
        private Boolean activo = true;

        // Campos opcionales para perfil Médico
        private Long especialidadId;
        private String numeroColegiatura;
        private String consultorio;
        private Integer duracionCitaMinutos;

        // Campos opcionales para perfil Paciente
        private String dni;
        private String numeroHistorialClinico;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ActualizarUsuarioRequest {
        @NotBlank(message = "El nombre es obligatorio")
        @Size(min = 2, max = 100)
        private String nombre;

        @NotBlank(message = "El apellido es obligatorio")
        @Size(min = 2, max = 100)
        private String apellido;

        @NotBlank(message = "El email es obligatorio")
        @Email(message = "Email no válido")
        private String email;

        @NotNull(message = "El rol es obligatorio")
        private Rol rol;

        @NotNull(message = "El estado activo es obligatorio")
        private Boolean activo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CambiarPasswordAdminRequest {
        @NotBlank(message = "La nueva contraseña es obligatoria")
        @Size(min = 6, max = 50, message = "La contraseña debe tener al menos 6 caracteres")
        private String nuevaPassword;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CambiarRolRequest {
        @NotNull(message = "El rol es obligatorio")
        private Rol nuevoRol;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CambiarEstadoRequest {
        @NotNull(message = "El estado activo es obligatorio")
        private Boolean activo;
        private String motivo;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VincularPerfilMedicoRequest {
        @NotNull(message = "La especialidad es obligatoria")
        private Long especialidadId;

        @NotBlank(message = "El número de colegiatura es obligatorio")
        private String numeroColegiatura;

        private String consultorio;

        @Builder.Default
        private Integer duracionCitaMinutos = 30;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VincularPerfilPacienteRequest {
        @NotBlank(message = "El DNI es obligatorio")
        private String dni;

        private String numeroHistorialClinico;
    }
}