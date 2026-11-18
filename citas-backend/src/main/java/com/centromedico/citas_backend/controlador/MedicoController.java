package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.MedicoDTOs.*;
import com.centromedico.citas_backend.servicio.MedicoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/medicos")
@RequiredArgsConstructor
public class MedicoController {

    private final MedicoService medicoService;

    @PostMapping
    public ResponseEntity<MedicoResponse> crearMedico(
            @Valid @RequestBody CrearMedicoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(medicoService.crearMedico(request));
    }

    @GetMapping
    public ResponseEntity<List<MedicoResponse>> listarMedicos() {
        return ResponseEntity.ok(medicoService.listarTodos());
    }

    @GetMapping("/{id}")
    public ResponseEntity<MedicoResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(medicoService.obtenerPorId(id));
    }

    @GetMapping("/especialidad/{especialidadId}")
    public ResponseEntity<List<MedicoResponse>> listarPorEspecialidad(@PathVariable Long especialidadId) {
        return ResponseEntity.ok(medicoService.listarPorEspecialidad(especialidadId));
    }

    @PutMapping("/{id}")
    public ResponseEntity<MedicoResponse> actualizarMedico(
            @PathVariable Long id,
            @Valid @RequestBody ActualizarMedicoRequest request) {
        return ResponseEntity.ok(medicoService.actualizarMedico(id, request));
    }

    @PostMapping("/{id}/horarios")
    public ResponseEntity<List<HorarioResponse>> configurarHorarios(
            @PathVariable Long id,
            @Valid @RequestBody List<HorarioRequest> horarios) {
        return ResponseEntity.ok(medicoService.configurarHorarios(id, horarios));
    }

    @GetMapping("/{id}/horarios")
    public ResponseEntity<List<HorarioResponse>> obtenerHorarios(@PathVariable Long id) {
        return ResponseEntity.ok(medicoService.obtenerHorarios(id));
    }

    @GetMapping("/{id}/disponibilidad")
    public ResponseEntity<List<SlotDisponibleResponse>> obtenerSlotsDisponibles(
            @PathVariable Long id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha) {
        return ResponseEntity.ok(medicoService.obtenerSlotsDisponibles(id, fecha));
    }
}
