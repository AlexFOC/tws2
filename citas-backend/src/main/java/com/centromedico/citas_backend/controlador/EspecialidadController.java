package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.EspecialidadDTOs.ActualizarEspecialidadRequest;
import com.centromedico.citas_backend.dto.EspecialidadDTOs.CrearEspecialidadRequest;
import com.centromedico.citas_backend.dto.EspecialidadDTOs.EspecialidadResponse;
import com.centromedico.citas_backend.servicio.EspecialidadService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/especialidades")
@RequiredArgsConstructor
public class EspecialidadController {

    private final EspecialidadService especialidadService;

    @PostMapping
    public ResponseEntity<EspecialidadResponse> crearEspecialidad(
            @Valid @RequestBody CrearEspecialidadRequest request) {
        EspecialidadResponse response = especialidadService.crearEspecialidad(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<List<EspecialidadResponse>> listarEspecialidades(
            @RequestParam(required = false, defaultValue = "false") boolean soloActivas) {
        List<EspecialidadResponse> lista = soloActivas
                ? especialidadService.listarActivas()
                : especialidadService.listarTodas();
        return ResponseEntity.ok(lista);
    }

    @GetMapping("/{id}")
    public ResponseEntity<EspecialidadResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(especialidadService.obtenerPorId(id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<EspecialidadResponse> actualizarEspecialidad(
            @PathVariable Long id,
            @Valid @RequestBody ActualizarEspecialidadRequest request) {
        return ResponseEntity.ok(especialidadService.actualizarEspecialidad(id, request));
    }

    @PatchMapping("/{id}/estado")
    public ResponseEntity<Void> cambiarEstado(
            @PathVariable Long id,
            @RequestParam boolean activa) {
        especialidadService.cambiarEstado(id, activa);
        return ResponseEntity.noContent().build();
    }
}
