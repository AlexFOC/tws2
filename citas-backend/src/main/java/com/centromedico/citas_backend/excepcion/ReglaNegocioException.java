package com.centromedico.citas_backend.excepcion;

/**
 * Excepción para violaciones de reglas de negocio del centro médico (HTTP 400).
 * Ejemplos: intentar cancelar con tiempo insuficiente, agendar en fecha pasada,
 * etc.
 */
public class ReglaNegocioException extends RuntimeException {

    public ReglaNegocioException(String mensaje) {
        super(mensaje);
    }
}
