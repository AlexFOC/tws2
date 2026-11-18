package com.centromedico.citas_backend.modelo;

import com.centromedico.citas_backend.auditoria.EntidadAuditable;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Entidad principal para la gestión de citas médicas con control de
 * concurrencia optimista (@Version)
 * para evitar colisiones de agenda y sobreventa de turnos.
 */
@Entity
@Table(name = "citas_medicas", indexes = {
        @Index(name = "idx_cita_codigo", columnList = "codigo_cita", unique = true),
        @Index(name = "idx_cita_medico_fecha", columnList = "medico_id, fecha_hora_inicio"),
        @Index(name = "idx_cita_paciente", columnList = "paciente_id"),
        @Index(name = "idx_cita_estado", columnList = "estado")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CitaMedica extends EntidadAuditable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "codigo_cita", nullable = false, unique = true, length = 36)
    private String codigoCita;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "paciente_id", nullable = false)
    private Paciente paciente;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "medico_id", nullable = false)
    private Medico medico;

    @Column(name = "fecha_hora_inicio", nullable = false)
    private LocalDateTime fechaHoraInicio;

    @Column(name = "fecha_hora_fin", nullable = false)
    private LocalDateTime fechaHoraFin;

    @Column(nullable = false, length = 500)
    private String motivo;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    @Column(nullable = false, length = 30)
    private EstadoCita estado = EstadoCita.PENDIENTE;

    @Column(name = "notas_diagnostico", columnDefinition = "TEXT")
    private String notasDiagnostico;

    @Column(name = "motivo_cancelacion", length = 500)
    private String motivoCancelacion;

    /**
     * Versión para bloqueo optimista (Optimistic Locking).
     * Evita que dos transacciones simultáneas confirmen o modifiquen la misma cita
     * al mismo tiempo.
     */
    @Version
    @Column(nullable = false)
    private Long version;
}
