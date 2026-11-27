package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.AuditoriaDTOs.AuditoriaCitaResponse;
import com.centromedico.citas_backend.servicio.AuditoriaService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/auditoria")
@RequiredArgsConstructor
public class AuditoriaController {

    private final AuditoriaService auditoriaService;

    @GetMapping("/citas/{citaId}")
    public ResponseEntity<List<AuditoriaCitaResponse>> obtenerHistorialPorCita(
            @PathVariable Long citaId) {
        return ResponseEntity.ok(auditoriaService.obtenerHistorialPorCita(citaId));
    }

    @GetMapping("/citas/rango")
    public ResponseEntity<List<AuditoriaCitaResponse>> obtenerHistorialPorRangoFechas(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime inicio,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fin) {
        return ResponseEntity.ok(auditoriaService.obtenerHistorialPorRangoFechas(inicio, fin));
    }

    @GetMapping("/buscar")
    public ResponseEntity<List<AuditoriaCitaResponse>> buscarAuditoria(
            @RequestParam(required = false) Long citaId,
            @RequestParam(required = false) com.centromedico.citas_backend.auditoria.TipoEventoAuditoria tipoEvento,
            @RequestParam(required = false) String usuario,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime inicio,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fin) {
        return ResponseEntity.ok(auditoriaService.buscarConFiltros(citaId, tipoEvento, usuario, inicio, fin));
    }
}
