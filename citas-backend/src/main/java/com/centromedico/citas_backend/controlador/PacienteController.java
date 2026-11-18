package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.PacienteDTOs.ActualizarPacienteRequest;
import com.centromedico.citas_backend.dto.PacienteDTOs.CrearPacienteRequest;
import com.centromedico.citas_backend.dto.PacienteDTOs.PacienteResponse;
import com.centromedico.citas_backend.servicio.PacienteService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/pacientes")
@RequiredArgsConstructor
public class PacienteController {

    private final PacienteService pacienteService;

    @PostMapping
    public ResponseEntity<PacienteResponse> crearPaciente(
            @Valid @RequestBody CrearPacienteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(pacienteService.crearPaciente(request));
    }

    @GetMapping
    public ResponseEntity<List<PacienteResponse>> listarPacientes() {
        return ResponseEntity.ok(pacienteService.listarTodos());
    }

    @GetMapping("/{id}")
    public ResponseEntity<PacienteResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(pacienteService.obtenerPorId(id));
    }

    @GetMapping("/dni/{dni}")
    public ResponseEntity<PacienteResponse> obtenerPorDni(@PathVariable String dni) {
        return ResponseEntity.ok(pacienteService.obtenerPorDni(dni));
    }

    @GetMapping("/usuario/{usuarioId}")
    public ResponseEntity<PacienteResponse> obtenerPorUsuarioId(@PathVariable Long usuarioId) {
        return ResponseEntity.ok(pacienteService.obtenerPorUsuarioId(usuarioId));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PacienteResponse> actualizarPaciente(
            @PathVariable Long id,
            @Valid @RequestBody ActualizarPacienteRequest request) {
        return ResponseEntity.ok(pacienteService.actualizarPaciente(id, request));
    }
}
