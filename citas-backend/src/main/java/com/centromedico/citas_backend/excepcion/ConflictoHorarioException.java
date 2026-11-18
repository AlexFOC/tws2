package com.centromedico.citas_backend.excepcion;

/**
 * Excepción lanzada cuando existe solapamiento o conflicto en la agenda de un
 * médico o paciente (HTTP 409).
 */
public class ConflictoHorarioException extends RuntimeException {

    public ConflictoHorarioException(String mensaje) {
        super(mensaje);
    }
}
