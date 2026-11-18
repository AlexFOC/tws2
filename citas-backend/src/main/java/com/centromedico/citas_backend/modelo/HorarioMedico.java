package com.centromedico.citas_backend.modelo;

import com.centromedico.citas_backend.auditoria.EntidadAuditable;
import jakarta.persistence.*;
import lombok.*;

import java.time.DayOfWeek;
import java.time.LocalTime;

/**
 * Franja de disponibilidad semanal de atención para un médico.
 */
@Entity
@Table(name = "horarios_medicos", indexes = {
        @Index(name = "idx_horario_medico_dia", columnList = "medico_id, dia_semana")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class HorarioMedico extends EntidadAuditable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "medico_id", nullable = false)
    private Medico medico;

    @Enumerated(EnumType.STRING)
    @Column(name = "dia_semana", nullable = false, length = 20)
    private DayOfWeek diaSemana;

    @Column(name = "hora_inicio", nullable = false)
    private LocalTime horaInicio;

    @Column(name = "hora_fin", nullable = false)
    private LocalTime horaFin;

    @Builder.Default
    @Column(nullable = false)
    private Boolean activo = true;
}
