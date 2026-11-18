package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.dto.PacienteDTOs.ActualizarPacienteRequest;
import com.centromedico.citas_backend.dto.PacienteDTOs.CrearPacienteRequest;
import com.centromedico.citas_backend.dto.PacienteDTOs.PacienteResponse;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.Paciente;
import com.centromedico.citas_backend.modelo.Rol;
import com.centromedico.citas_backend.modelo.Usuario;
import com.centromedico.citas_backend.repositorio.PacienteRepository;
import com.centromedico.citas_backend.repositorio.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PacienteService {

    private final PacienteRepository pacienteRepository;
    private final UsuarioRepository usuarioRepository;

    @Transactional
    public PacienteResponse crearPaciente(CrearPacienteRequest req) {
        Usuario usuario = usuarioRepository.findById(req.getUsuarioId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", req.getUsuarioId()));

        if (usuario.getRol() != Rol.ROLE_PACIENTE) {
            throw new ReglaNegocioException("El usuario seleccionado no tiene el rol ROLE_PACIENTE");
        }

        if (pacienteRepository.findByUsuarioId(req.getUsuarioId()).isPresent()) {
            throw new ReglaNegocioException("El usuario ya se encuentra registrado como paciente");
        }

        if (pacienteRepository.existsByDni(req.getDni().trim())) {
            throw new ReglaNegocioException("Ya existe un paciente con el documento: " + req.getDni());
        }

        String nroHistorial = req.getNumeroHistorialClinico();
        if (nroHistorial == null || nroHistorial.isBlank()) {
            nroHistorial = "HC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        }

        Paciente paciente = Paciente.builder()
                .usuario(usuario)
                .dni(req.getDni().trim())
                .telefono(req.getTelefono())
                .fechaNacimiento(req.getFechaNacimiento())
                .direccion(req.getDireccion())
                .numeroHistorialClinico(nroHistorial)
                .activo(true)
                .build();

        return mapearAResponse(pacienteRepository.save(paciente));
    }

    @Transactional(readOnly = true)
    public PacienteResponse obtenerPorId(Long id) {
        Paciente paciente = pacienteRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Paciente", "ID", id));
        return mapearAResponse(paciente);
    }

    @Transactional(readOnly = true)
    public PacienteResponse obtenerPorDni(String dni) {
        Paciente paciente = pacienteRepository.findByDni(dni)
                .orElseThrow(() -> new RecursoNoEncontradoException("Paciente", "DNI", dni));
        return mapearAResponse(paciente);
    }

    @Transactional(readOnly = true)
    public PacienteResponse obtenerPorUsuarioId(Long usuarioId) {
        Paciente paciente = pacienteRepository.findByUsuarioId(usuarioId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Paciente", "UsuarioID", usuarioId));
        return mapearAResponse(paciente);
    }

    @Transactional(readOnly = true)
    public List<PacienteResponse> listarTodos() {
        return pacienteRepository.findAll().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional
    public PacienteResponse actualizarPaciente(Long id, ActualizarPacienteRequest req) {
        Paciente paciente = pacienteRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Paciente", "ID", id));

        paciente.setTelefono(req.getTelefono());
        paciente.setDireccion(req.getDireccion());
        if (req.getFechaNacimiento() != null) {
            paciente.setFechaNacimiento(req.getFechaNacimiento());
        }
        if (req.getActivo() != null) {
            paciente.setActivo(req.getActivo());
        }

        return mapearAResponse(pacienteRepository.save(paciente));
    }

    private PacienteResponse mapearAResponse(Paciente p) {
        return PacienteResponse.builder()
                .id(p.getId())
                .usuarioId(p.getUsuario().getId())
                .nombreCompleto(p.getUsuario().getNombre() + " " + p.getUsuario().getApellido())
                .email(p.getUsuario().getEmail())
                .dni(p.getDni())
                .telefono(p.getTelefono())
                .fechaNacimiento(p.getFechaNacimiento())
                .direccion(p.getDireccion())
                .numeroHistorialClinico(p.getNumeroHistorialClinico())
                .activo(p.getActivo())
                .build();
    }
}
