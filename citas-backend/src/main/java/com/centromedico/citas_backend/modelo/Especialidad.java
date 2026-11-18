package com.centromedico.citas_backend.modelo;

import com.centromedico.citas_backend.auditoria.EntidadAuditable;
import jakarta.persistence.*;
import lombok.*;

/**
 * Especialidad médica (Cardiología, Pediatría, Dermatología, etc.).
 */
@Entity
@Table(name = "especialidades", indexes = {
        @Index(name = "idx_especialidad_nombre", columnList = "nombre", unique = true)
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Especialidad extends EntidadAuditable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 100)
    private String nombre;

    @Column(length = 300)
    private String descripcion;

    @Builder.Default
    @Column(nullable = false)
    private Boolean activa = true;
}
