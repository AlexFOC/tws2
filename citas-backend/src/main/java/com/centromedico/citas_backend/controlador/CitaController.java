package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.CitaDTOs.*;
import com.centromedico.citas_backend.modelo.EstadoCita;
import com.centromedico.citas_backend.servicio.CitaService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/citas")
@RequiredArgsConstructor
public class CitaController {

    private final CitaService citaService;

    @PostMapping
    public ResponseEntity<CitaResponse> agendarCita(
            @Valid @RequestBody AgendarCitaRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "PUBLICO";
        String ip = obtenerIpCliente(httpRequest);
        CitaResponse response = citaService.agendarCita(request, usuario, "USUARIO", ip);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<CitaResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(citaService.obtenerPorId(id));
    }

    @GetMapping(value = "/{id}/ics", produces = "text/calendar;charset=UTF-8")
    public ResponseEntity<byte[]> descargarIcs(@PathVariable Long id) {
        byte[] icsData = citaService.exportarIcs(id);
        CitaResponse cita = citaService.obtenerPorId(id);
        String filename = "cita-" + (cita.getCodigoCita() != null ? cita.getCodigoCita() : id) + ".ics";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, "text/calendar; charset=utf-8")
                .body(icsData);
    }

    @GetMapping(value = "/agenda.ics", produces = "text/calendar;charset=UTF-8")
    public ResponseEntity<byte[]> descargarAgendaIcs(
            @RequestParam(required = false) Long medicoId,
            @RequestParam(required = false) Long pacienteId) {
        byte[] icsData = citaService.exportarAgendaIcs(medicoId, pacienteId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"agenda-citas.ics\"")
                .header(HttpHeaders.CONTENT_TYPE, "text/calendar; charset=utf-8")
                .body(icsData);
    }

    @GetMapping("/codigo/{codigoCita}")
    public ResponseEntity<CitaResponse> obtenerPorCodigo(@PathVariable String codigoCita) {
        return ResponseEntity.ok(citaService.obtenerPorCodigo(codigoCita));
    }

    @GetMapping("/paciente/{pacienteId}")
    public ResponseEntity<List<CitaResponse>> listarPorPaciente(@PathVariable Long pacienteId) {
        return ResponseEntity.ok(citaService.listarPorPaciente(pacienteId));
    }

    @GetMapping("/medico/{medicoId}")
    public ResponseEntity<List<CitaResponse>> listarPorMedicoYFecha(
            @PathVariable Long medicoId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha) {
        return ResponseEntity.ok(citaService.listarPorMedicoYFecha(medicoId, fecha));
    }

    @GetMapping
    public ResponseEntity<List<CitaResponse>> listarCitas(
            @RequestParam(required = false) EstadoCita estado) {
        List<CitaResponse> citas = (estado != null)
                ? citaService.listarPorEstado(estado)
                : citaService.listarTodas();
        return ResponseEntity.ok(citas);
    }

    @PostMapping("/{id}/cancelar")
    public ResponseEntity<CitaResponse> cancelarCita(
            @PathVariable Long id,
            @Valid @RequestBody CancelarCitaRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "PUBLICO";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(citaService.cancelarCita(id, request, usuario, "USUARIO", ip));
    }

    @PostMapping("/{id}/atender")
    public ResponseEntity<CitaResponse> atenderCita(
            @PathVariable Long id,
            @Valid @RequestBody AtenderCitaRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "MEDICO";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(citaService.atenderCita(id, request, usuario, "ROLE_MEDICO", ip));
    }

    @PostMapping("/{id}/reprogramar")
    public ResponseEntity<CitaResponse> reprogramarCita(
            @PathVariable Long id,
            @Valid @RequestBody ReprogramarCitaRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "USUARIO";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(citaService.reprogramarCita(id, request, usuario, "USUARIO", ip));
    }

    @PatchMapping("/{id}/estado")
    public ResponseEntity<CitaResponse> cambiarEstadoCita(
            @PathVariable Long id,
            @Valid @RequestBody CambiarEstadoCitaRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(citaService.cambiarEstado(id, request, usuario, "ROLE_ADMIN", ip));
    }

    @PostMapping("/{id}/reasignar")
    public ResponseEntity<CitaResponse> reasignarMedico(
            @PathVariable Long id,
            @Valid @RequestBody ReasignarMedicoRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(citaService.reasignarMedico(id, request, usuario, "ROLE_ADMIN", ip));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminarCita(
            @PathVariable Long id,
            @RequestParam(required = false) String motivo,
            HttpServletRequest httpRequest,
            Principal principal) {
        String usuario = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        citaService.eliminarCita(id, motivo, usuario, "ROLE_ADMIN", ip);
        return ResponseEntity.noContent().build();
    }

    private String obtenerIpCliente(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
