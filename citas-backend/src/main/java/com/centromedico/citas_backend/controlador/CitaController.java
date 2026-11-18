package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.CitaDTOs.*;
import com.centromedico.citas_backend.modelo.EstadoCita;
import com.centromedico.citas_backend.servicio.CitaService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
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

    private String obtenerIpCliente(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
