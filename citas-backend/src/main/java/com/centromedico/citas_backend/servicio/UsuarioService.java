package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import com.centromedico.citas_backend.dto.UsuarioDTOs.*;
import com.centromedico.citas_backend.excepcion.OperacionNoPermitidaException;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.*;
import com.centromedico.citas_backend.repositorio.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class UsuarioService {

    private final UsuarioRepository usuarioRepository;
    private final MedicoRepository medicoRepository;
    private final PacienteRepository pacienteRepository;
    private final EspecialidadRepository especialidadRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditoriaService auditoriaService;

    @Transactional(readOnly = true)
    public List<UsuarioResponse> listarTodos() {
        return usuarioRepository.findAll().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public UsuarioResponse obtenerPorId(Long id) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));
        return mapearAResponse(usuario);
    }

    @Transactional
    public UsuarioResponse crearUsuario(CrearUsuarioAdminRequest req, String adminUser, String ip) {
        if (usuarioRepository.existsByEmail(req.getEmail().trim().toLowerCase())) {
            throw new ReglaNegocioException("Ya existe una cuenta con el correo: " + req.getEmail());
        }

        Usuario usuario = Usuario.builder()
                .nombre(req.getNombre().trim())
                .apellido(req.getApellido().trim())
                .email(req.getEmail().trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .rol(req.getRol())
                .activo(req.getActivo() != null ? req.getActivo() : true)
                .build();

        Usuario guardado = usuarioRepository.save(usuario);

        // Si se especificó rol MEDICO y se pasaron datos médicos
        if (req.getRol() == Rol.ROLE_MEDICO && req.getEspecialidadId() != null) {
            Especialidad esp = especialidadRepository.findById(req.getEspecialidadId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", req.getEspecialidadId()));

            String colegiatura = (req.getNumeroColegiatura() != null && !req.getNumeroColegiatura().isBlank())
                    ? req.getNumeroColegiatura().trim()
                    : "COL-" + guardado.getId();

            Medico medico = Medico.builder()
                    .usuario(guardado)
                    .especialidad(esp)
                    .numeroColegiatura(colegiatura)
                    .consultorio(req.getConsultorio() != null ? req.getConsultorio() : "Cons-101")
                    .duracionCitaMinutos(req.getDuracionCitaMinutos() != null ? req.getDuracionCitaMinutos() : 30)
                    .activo(guardado.getActivo())
                    .build();
            medicoRepository.save(medico);
        }

        // Si se especificó rol PACIENTE y se pasaron datos de paciente
        if (req.getRol() == Rol.ROLE_PACIENTE) {
            String dni = (req.getDni() != null && !req.getDni().isBlank())
                    ? req.getDni().trim()
                    : "DNI-" + guardado.getId();
            String hc = (req.getNumeroHistorialClinico() != null && !req.getNumeroHistorialClinico().isBlank())
                    ? req.getNumeroHistorialClinico().trim()
                    : "HC-" + String.format("%08d", guardado.getId());

            Paciente paciente = Paciente.builder()
                    .usuario(guardado)
                    .dni(dni)
                    .numeroHistorialClinico(hc)
                    .activo(guardado.getActivo())
                    .build();
            pacienteRepository.save(paciente);
        }

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.CREACION,
                adminUser,
                "ROLE_ADMIN",
                ip,
                null,
                "ACTIVO",
                "Creación de usuario por administrador",
                "Usuario ID: " + guardado.getId() + " | Email: " + guardado.getEmail() + " | Rol: " + guardado.getRol()
        );

        return mapearAResponse(guardado);
    }

    @Transactional
    public UsuarioResponse actualizarUsuario(Long id, ActualizarUsuarioRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        String nuevoEmail = req.getEmail().trim().toLowerCase();
        if (!usuario.getEmail().equalsIgnoreCase(nuevoEmail) && usuarioRepository.existsByEmail(nuevoEmail)) {
            throw new ReglaNegocioException("El correo ya está en uso por otro usuario: " + nuevoEmail);
        }

        Rol rolAnterior = usuario.getRol();
        Boolean activoAnterior = usuario.getActivo();

        usuario.setNombre(req.getNombre().trim());
        usuario.setApellido(req.getApellido().trim());
        usuario.setEmail(nuevoEmail);
        usuario.setRol(req.getRol());
        usuario.setActivo(req.getActivo());

        Usuario guardado = usuarioRepository.save(usuario);

        // Si se desactivó el usuario, desactivar también sus perfiles asociados
        if (!guardado.getActivo()) {
            medicoRepository.findByUsuarioId(guardado.getId()).ifPresent(m -> {
                m.setActivo(false);
                medicoRepository.save(m);
            });
            pacienteRepository.findByUsuarioId(guardado.getId()).ifPresent(p -> {
                p.setActivo(false);
                pacienteRepository.save(p);
            });
        }

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.MODIFICACION_USUARIO,
                adminUser,
                "ROLE_ADMIN",
                ip,
                rolAnterior != null ? rolAnterior.name() : "N/A",
                guardado.getRol() != null ? guardado.getRol().name() : "N/A",
                "Actualización de datos de usuario por administrador",
                "Usuario ID: " + guardado.getId() + " (" + guardado.getNombre() + " " + guardado.getApellido() + " - " + guardado.getEmail() + ") | Activo: " + guardado.getActivo()
        );

        return mapearAResponse(guardado);
    }

    @Transactional
    public void cambiarPassword(Long id, CambiarPasswordAdminRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        usuario.setPasswordHash(passwordEncoder.encode(req.getNuevaPassword()));
        usuarioRepository.save(usuario);

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.RESET_PASSWORD,
                adminUser,
                "ROLE_ADMIN",
                ip,
                null,
                "PASSWORD_ACTUALIZADA",
                "Restablecimiento de contraseña ejecutado por administrador",
                "Usuario afectado ID: " + usuario.getId() + " (" + usuario.getEmail() + ")"
        );
    }

    @Transactional
    public UsuarioResponse cambiarRol(Long id, CambiarRolRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        Rol anterior = usuario.getRol();
        usuario.setRol(req.getNuevoRol());
        Usuario guardado = usuarioRepository.save(usuario);

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.MODIFICACION_USUARIO,
                adminUser,
                "ROLE_ADMIN",
                ip,
                anterior.name(),
                req.getNuevoRol().name(),
                "Cambio de rol de usuario por administrador",
                "Usuario ID: " + usuario.getId() + " -> Nuevo rol: " + req.getNuevoRol()
        );

        return mapearAResponse(guardado);
    }

    @Transactional
    public UsuarioResponse cambiarEstadoActivo(Long id, CambiarEstadoRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        if (adminUser != null && adminUser.equalsIgnoreCase(usuario.getEmail()) && !req.getActivo()) {
            throw new OperacionNoPermitidaException("Un administrador no puede desactivar su propia cuenta en sesión");
        }

        Boolean anterior = usuario.getActivo();
        usuario.setActivo(req.getActivo());
        Usuario guardado = usuarioRepository.save(usuario);

        // Sincronizar perfiles
        medicoRepository.findByUsuarioId(guardado.getId()).ifPresent(m -> {
            m.setActivo(req.getActivo());
            medicoRepository.save(m);
        });
        pacienteRepository.findByUsuarioId(guardado.getId()).ifPresent(p -> {
            p.setActivo(req.getActivo());
            pacienteRepository.save(p);
        });

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.BLOQUEO_ACCESO,
                adminUser,
                "ROLE_ADMIN",
                ip,
                anterior ? "ACTIVO" : "INACTIVO",
                req.getActivo() ? "ACTIVO" : "BLOQUEADO",
                req.getMotivo() != null ? req.getMotivo() : (req.getActivo() ? "Desbloqueo de acceso" : "Bloqueo preventivo por actividad sospechosa"),
                "Usuario ID: " + guardado.getId() + " (" + guardado.getEmail() + ")"
        );

        return mapearAResponse(guardado);
    }

    @Transactional
    public UsuarioResponse vincularPerfilMedico(Long id, VincularPerfilMedicoRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        Especialidad esp = especialidadRepository.findById(req.getEspecialidadId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", req.getEspecialidadId()));

        Optional<Medico> optMedico = medicoRepository.findByUsuarioId(usuario.getId());
        Medico medico;
        if (optMedico.isPresent()) {
            medico = optMedico.get();
            medico.setEspecialidad(esp);
            medico.setNumeroColegiatura(req.getNumeroColegiatura().trim());
            if (req.getConsultorio() != null) medico.setConsultorio(req.getConsultorio().trim());
            if (req.getDuracionCitaMinutos() != null) medico.setDuracionCitaMinutos(req.getDuracionCitaMinutos());
        } else {
            medico = Medico.builder()
                    .usuario(usuario)
                    .especialidad(esp)
                    .numeroColegiatura(req.getNumeroColegiatura().trim())
                    .consultorio(req.getConsultorio() != null ? req.getConsultorio().trim() : "Cons-101")
                    .duracionCitaMinutos(req.getDuracionCitaMinutos() != null ? req.getDuracionCitaMinutos() : 30)
                    .activo(usuario.getActivo())
                    .build();
        }

        medicoRepository.save(medico);

        if (usuario.getRol() != Rol.ROLE_MEDICO) {
            usuario.setRol(Rol.ROLE_MEDICO);
            usuarioRepository.save(usuario);
        }

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.MODIFICACION_USUARIO,
                adminUser,
                "ROLE_ADMIN",
                ip,
                null,
                "PERFIL_MEDICO_VINCULADO",
                "Vinculación de perfil médico a cuenta de usuario",
                "Usuario ID: " + usuario.getId() + " | Especialidad: " + esp.getNombre()
        );

        return mapearAResponse(usuario);
    }

    @Transactional
    public UsuarioResponse vincularPerfilPaciente(Long id, VincularPerfilPacienteRequest req, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        Optional<Paciente> optPaciente = pacienteRepository.findByUsuarioId(usuario.getId());
        Paciente paciente;
        if (optPaciente.isPresent()) {
            paciente = optPaciente.get();
            paciente.setDni(req.getDni().trim());
            if (req.getNumeroHistorialClinico() != null) {
                paciente.setNumeroHistorialClinico(req.getNumeroHistorialClinico().trim());
            }
        } else {
            String hc = (req.getNumeroHistorialClinico() != null && !req.getNumeroHistorialClinico().isBlank())
                    ? req.getNumeroHistorialClinico().trim()
                    : "HC-" + String.format("%08d", usuario.getId());

            paciente = Paciente.builder()
                    .usuario(usuario)
                    .dni(req.getDni().trim())
                    .numeroHistorialClinico(hc)
                    .activo(usuario.getActivo())
                    .build();
        }

        pacienteRepository.save(paciente);

        if (usuario.getRol() != Rol.ROLE_PACIENTE) {
            usuario.setRol(Rol.ROLE_PACIENTE);
            usuarioRepository.save(usuario);
        }

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.MODIFICACION_USUARIO,
                adminUser,
                "ROLE_ADMIN",
                ip,
                null,
                "PERFIL_PACIENTE_VINCULADO",
                "Vinculación de perfil paciente a cuenta de usuario",
                "Usuario ID: " + usuario.getId() + " | DNI: " + req.getDni()
        );

        return mapearAResponse(usuario);
    }

    @Transactional
    public void eliminarUsuario(Long id, String adminUser, String ip) {
        Usuario usuario = usuarioRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", id));

        if (adminUser != null && adminUser.equalsIgnoreCase(usuario.getEmail())) {
            throw new OperacionNoPermitidaException("No puedes eliminar tu propia cuenta de administrador en sesión");
        }

        // En entornos clínicos, el borrado seguro desactiva la cuenta para preservar la integridad referencial histórica
        usuario.setActivo(false);
        usuarioRepository.save(usuario);

        medicoRepository.findByUsuarioId(usuario.getId()).ifPresent(m -> {
            m.setActivo(false);
            medicoRepository.save(m);
        });

        pacienteRepository.findByUsuarioId(usuario.getId()).ifPresent(p -> {
            p.setActivo(false);
            pacienteRepository.save(p);
        });

        auditoriaService.registrarEvento(
                0L,
                TipoEventoAuditoria.ELIMINACION,
                adminUser,
                "ROLE_ADMIN",
                ip,
                "ACTIVO",
                "ELIMINADO_DESACTIVADO",
                "Baja lógica y desactivación total de cuenta de usuario",
                "Usuario ID: " + usuario.getId() + " (" + usuario.getEmail() + ")"
        );
    }

    private UsuarioResponse mapearAResponse(Usuario u) {
        PerfilMedicoResumen perfilMed = null;
        Optional<Medico> optM = medicoRepository.findByUsuarioId(u.getId());
        if (optM.isPresent()) {
            Medico m = optM.get();
            perfilMed = PerfilMedicoResumen.builder()
                    .medicoId(m.getId())
                    .especialidadId(m.getEspecialidad().getId())
                    .nombreEspecialidad(m.getEspecialidad().getNombre())
                    .numeroColegiatura(m.getNumeroColegiatura())
                    .consultorio(m.getConsultorio())
                    .duracionCitaMinutos(m.getDuracionCitaMinutos())
                    .build();
        }

        PerfilPacienteResumen perfilPac = null;
        Optional<Paciente> optP = pacienteRepository.findByUsuarioId(u.getId());
        if (optP.isPresent()) {
            Paciente p = optP.get();
            perfilPac = PerfilPacienteResumen.builder()
                    .pacienteId(p.getId())
                    .dni(p.getDni())
                    .numeroHistorialClinico(p.getNumeroHistorialClinico())
                    .build();
        }

        return UsuarioResponse.builder()
                .id(u.getId())
                .nombre(u.getNombre())
                .apellido(u.getApellido())
                .nombreCompleto(u.getNombre() + " " + u.getApellido())
                .email(u.getEmail())
                .rol(u.getRol())
                .activo(u.getActivo())
                .fechaCreacion(u.getFechaCreacion())
                .fechaModificacion(u.getFechaModificacion())
                .perfilMedico(perfilMed)
                .perfilPaciente(perfilPac)
                .build();
    }
}
