package com.centromedico.citas_backend.modelo;

import com.centromedico.citas_backend.auditoria.EntidadAuditable;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

/**
 * Entidad Paciente asociada a un usuario del sistema e historial clínico.
 */
@Entity
@Table(name = "pacientes", indexes = {
        @Index(name = "idx_paciente_dni", columnList = "dni", unique = true),
        @Index(name = "idx_paciente_historial", columnList = "numero_historial_clinico", unique = true)
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Paciente extends EntidadAuditable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id", nullable = false, unique = true)
    private Usuario usuario;

    @Column(nullable = false, unique = true, length = 30)
    private String dni;

    @Column(length = 20)
    private String telefono;

    @Column(name = "fecha_nacimiento")
    private LocalDate fechaNacimiento;

    @Column(length = 250)
    private String direccion;

    @Column(name = "numero_historial_clinico", unique = true, length = 50)
    private String numeroHistorialClinico;

    @Builder.Default
    @Column(nullable = false)
    private Boolean activo = true;
}
