package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.UsuarioDTOs.*;
import com.centromedico.citas_backend.servicio.UsuarioService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/usuarios")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('ROLE_ADMIN')")
public class UsuarioController {

    private final UsuarioService usuarioService;

    @GetMapping
    public ResponseEntity<List<UsuarioResponse>> listarTodos() {
        return ResponseEntity.ok(usuarioService.listarTodos());
    }

    @GetMapping("/{id}")
    public ResponseEntity<UsuarioResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(usuarioService.obtenerPorId(id));
    }

    @PostMapping
    public ResponseEntity<UsuarioResponse> crearUsuario(
            @Valid @RequestBody CrearUsuarioAdminRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.status(HttpStatus.CREATED).body(usuarioService.crearUsuario(request, adminUser, ip));
    }

    @PutMapping("/{id}")
    public ResponseEntity<UsuarioResponse> actualizarUsuario(
            @PathVariable Long id,
            @Valid @RequestBody ActualizarUsuarioRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(usuarioService.actualizarUsuario(id, request, adminUser, ip));
    }

    @PatchMapping("/{id}/password")
    public ResponseEntity<Void> cambiarPassword(
            @PathVariable Long id,
            @Valid @RequestBody CambiarPasswordAdminRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        usuarioService.cambiarPassword(id, request, adminUser, ip);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/rol")
    public ResponseEntity<UsuarioResponse> cambiarRol(
            @PathVariable Long id,
            @Valid @RequestBody CambiarRolRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(usuarioService.cambiarRol(id, request, adminUser, ip));
    }

    @PatchMapping("/{id}/estado")
    public ResponseEntity<UsuarioResponse> cambiarEstado(
            @PathVariable Long id,
            @Valid @RequestBody CambiarEstadoRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(usuarioService.cambiarEstadoActivo(id, request, adminUser, ip));
    }

    @PostMapping("/{id}/vincular-medico")
    public ResponseEntity<UsuarioResponse> vincularPerfilMedico(
            @PathVariable Long id,
            @Valid @RequestBody VincularPerfilMedicoRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(usuarioService.vincularPerfilMedico(id, request, adminUser, ip));
    }

    @PostMapping("/{id}/vincular-paciente")
    public ResponseEntity<UsuarioResponse> vincularPerfilPaciente(
            @PathVariable Long id,
            @Valid @RequestBody VincularPerfilPacienteRequest request,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        return ResponseEntity.ok(usuarioService.vincularPerfilPaciente(id, request, adminUser, ip));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminarUsuario(
            @PathVariable Long id,
            HttpServletRequest httpRequest,
            Principal principal) {
        String adminUser = principal != null ? principal.getName() : "ADMIN";
        String ip = obtenerIpCliente(httpRequest);
        usuarioService.eliminarUsuario(id, adminUser, ip);
        return ResponseEntity.noContent().build();
    }

    private String obtenerIpCliente(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        if (ip == null || ip.isEmpty() || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getRemoteAddr();
        }
        return (ip != null && ip.contains(",")) ? ip.split(",")[0].trim() : ip;
    }
}
