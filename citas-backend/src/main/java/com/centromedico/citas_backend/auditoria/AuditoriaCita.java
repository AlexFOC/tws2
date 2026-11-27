package com.centromedico.citas_backend.auditoria;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/**
 * Entidad de bitácora forense para registrar de forma inmutable cada cambio o
 * acción
 * realizada sobre una cita médica (quién, cuándo, qué cambió y desde qué IP).
 */
@Entity
@Table(name = "auditoria_citas", indexes = {
        @Index(name = "idx_auditoria_cita_id", columnList = "cita_id"),
        @Index(name = "idx_auditoria_fecha", columnList = "fecha_hora"),
        @Index(name = "idx_auditoria_usuario", columnList = "usuario_responsable")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditoriaCita {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cita_id", nullable = false)
    private Long citaId;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_evento", nullable = false, length = 30)
    private TipoEventoAuditoria tipoEvento;

    @Column(name = "usuario_responsable", nullable = false, length = 100)
    private String usuarioResponsable;

    @Column(name = "rol_usuario", length = 30)
    private String rolUsuario;

    @Column(name = "ip_origen", length = 45)
    private String ipOrigen;

    @Column(name = "fecha_hora", nullable = false)
    private LocalDateTime fechaHora;

    @Column(name = "estado_anterior", length = 100)
    private String estadoAnterior;

    @Column(name = "estado_nuevo", length = 100)
    private String estadoNuevo;

    @Column(name = "motivo_cambio", length = 500)
    private String motivoCambio;

    @Column(name = "detalles", columnDefinition = "TEXT")
    private String detalles;

    @PrePersist
    public void prePersist() {
        if (this.fechaHora == null) {
            this.fechaHora = LocalDateTime.now();
        }
    }
}
