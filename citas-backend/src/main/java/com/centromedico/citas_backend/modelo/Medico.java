package com.centromedico.citas_backend.modelo;

import com.centromedico.citas_backend.auditoria.EntidadAuditable;
import jakarta.persistence.*;
import lombok.*;

/**
 * Entidad Médico asociada a un usuario del sistema y a una especialidad.
 */
@Entity
@Table(name = "medicos", indexes = {
        @Index(name = "idx_medico_colegiatura", columnList = "numero_colegiatura", unique = true),
        @Index(name = "idx_medico_especialidad", columnList = "especialidad_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Medico extends EntidadAuditable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id", nullable = false, unique = true)
    private Usuario usuario;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "especialidad_id", nullable = false)
    private Especialidad especialidad;

    @Column(name = "numero_colegiatura", nullable = false, unique = true, length = 50)
    private String numeroColegiatura;

    @Builder.Default
    @Column(name = "duracion_cita_minutos", nullable = false)
    private Integer duracionCitaMinutos = 30;

    @Column(length = 50)
    private String consultorio;

    @Builder.Default
    @Column(nullable = false)
    private Boolean activo = true;
}
