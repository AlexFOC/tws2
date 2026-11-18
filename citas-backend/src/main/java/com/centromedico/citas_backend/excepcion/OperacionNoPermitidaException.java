package com.centromedico.citas_backend.excepcion;

/**
 * Excepción lanzada cuando el usuario autenticado intenta ejecutar una acción
 * que no le corresponde (HTTP 403).
 * Ejemplo: Un paciente intentando cancelar una cita que pertenece a otro
 * paciente.
 */
public class OperacionNoPermitidaException extends RuntimeException {

    public OperacionNoPermitidaException(String mensaje) {
        super(mensaje);
    }
}
