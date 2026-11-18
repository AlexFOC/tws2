package com.centromedico.citas_backend.dto;

import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class AuditoriaDTOs {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuditoriaCitaResponse {
        private Long id;
        private Long citaId;
        private TipoEventoAuditoria tipoEvento;
        private String usuarioResponsable;
        private String rolUsuario;
        private String ipOrigen;
        private LocalDateTime fechaHora;
        private String estadoAnterior;
        private String estadoNuevo;
        private String motivoCambio;
        private String detalles;
    }
}
