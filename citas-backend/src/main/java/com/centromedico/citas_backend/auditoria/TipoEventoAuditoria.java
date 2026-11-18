package com.centromedico.citas_backend.auditoria;

/**
 * Tipos de eventos auditables para la trazabilidad forense de citas médicas.
 */
public enum TipoEventoAuditoria {
    CREACION,
    CONFIRMACION,
    REPROGRAMACION,
    ATENCION,
    CANCELACION,
    CAMBIO_ESTADO
}
