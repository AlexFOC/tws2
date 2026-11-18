package com.centromedico.citas_backend.excepcion;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Representa el detalle de un error de validación en un campo específico de un
 * DTO.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ErrorCampo {
    private String campo;
    private String mensaje;
    private Object valorRechazado;
}
