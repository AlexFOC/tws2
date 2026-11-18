package com.centromedico.citas_backend.modelo;

/**
 * Estados del ciclo de vida de una cita médica.
 */
public enum EstadoCita {
    PENDIENTE,
    CONFIRMADA,
    ATENDIDA,
    CANCELADA,
    NO_ASISTIO
}
