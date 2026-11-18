package com.centromedico.citas_backend.excepcion;

/**
 * Excepción lanzada cuando una entidad (Médico, Cita, Paciente, etc.) no existe
 * en la base de datos (HTTP 404).
 */
public class RecursoNoEncontradoException extends RuntimeException {

    public RecursoNoEncontradoException(String mensaje) {
        super(mensaje);
    }

    public RecursoNoEncontradoException(String recurso, String campo, Object valor) {
        super(String.format("%s no encontrado(a) con %s: '%s'", recurso, campo, valor));
    }
}
