package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.dto.EspecialidadDTOs.ActualizarEspecialidadRequest;
import com.centromedico.citas_backend.dto.EspecialidadDTOs.CrearEspecialidadRequest;
import com.centromedico.citas_backend.dto.EspecialidadDTOs.EspecialidadResponse;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.Especialidad;
import com.centromedico.citas_backend.repositorio.EspecialidadRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class EspecialidadService {

    private final EspecialidadRepository especialidadRepository;

    @Transactional
    public EspecialidadResponse crearEspecialidad(CrearEspecialidadRequest req) {
        if (especialidadRepository.existsByNombre(req.getNombre().trim())) {
            throw new ReglaNegocioException("Ya existe una especialidad con el nombre: " + req.getNombre());
        }

        Especialidad esp = Especialidad.builder()
                .nombre(req.getNombre().trim())
                .descripcion(req.getDescripcion())
                .activa(true)
                .build();

        Especialidad guardada = especialidadRepository.save(esp);
        return mapearAResponse(guardada);
    }

    @Transactional(readOnly = true)
    public List<EspecialidadResponse> listarTodas() {
        return especialidadRepository.findAll().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EspecialidadResponse> listarActivas() {
        return especialidadRepository.findByActivaTrue().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public EspecialidadResponse obtenerPorId(Long id) {
        Especialidad esp = especialidadRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", id));
        return mapearAResponse(esp);
    }

    @Transactional
    public EspecialidadResponse actualizarEspecialidad(Long id, ActualizarEspecialidadRequest req) {
        Especialidad esp = especialidadRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", id));

        String nuevoNombre = req.getNombre().trim();
        if (!esp.getNombre().equalsIgnoreCase(nuevoNombre) && especialidadRepository.existsByNombre(nuevoNombre)) {
            throw new ReglaNegocioException("Ya existe otra especialidad con el nombre: " + nuevoNombre);
        }

        esp.setNombre(nuevoNombre);
        esp.setDescripcion(req.getDescripcion());
        if (req.getActiva() != null) {
            esp.setActiva(req.getActiva());
        }

        return mapearAResponse(especialidadRepository.save(esp));
    }

    @Transactional
    public void cambiarEstado(Long id, boolean activa) {
        Especialidad esp = especialidadRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", id));
        esp.setActiva(activa);
        especialidadRepository.save(esp);
    }

    private EspecialidadResponse mapearAResponse(Especialidad e) {
        return EspecialidadResponse.builder()
                .id(e.getId())
                .nombre(e.getNombre())
                .descripcion(e.getDescripcion())
                .activa(e.getActiva())
                .build();
    }
}
