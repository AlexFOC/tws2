package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import com.centromedico.citas_backend.dto.CitaDTOs.*;
import com.centromedico.citas_backend.excepcion.ConflictoHorarioException;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.*;
import com.centromedico.citas_backend.repositorio.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class CitaService {

    private final CitaMedicaRepository citaMedicaRepository;
    private final PacienteRepository pacienteRepository;
    private final MedicoRepository medicoRepository;
    private final HorarioMedicoRepository horarioMedicoRepository;
    private final UsuarioRepository usuarioRepository;
    private final AuditoriaService auditoriaService;
    private final ICalendarService iCalendarService;

    @Transactional
    public CitaResponse agendarCita(AgendarCitaRequest req, String usuario, String rol, String ip) {
        Paciente paciente = pacienteRepository.findById(req.getPacienteId())
                .or(() -> pacienteRepository.findByUsuarioId(req.getPacienteId()))
                .orElseGet(() -> {
                    // Si el usuario autenticado es un paciente sin perfil registrado, crearlo automáticamente
                    return usuarioRepository.findByEmail(usuario)
                            .filter(u -> u.getRol() == Rol.ROLE_PACIENTE)
                            .map(u -> pacienteRepository.save(Paciente.builder()
                                    .usuario(u)
                                    .dni("AUTO-" + u.getId())
                                    .numeroHistorialClinico("HC-" + String.format("%08d", u.getId()))
                                    .activo(true)
                                    .build()))
                            .orElseThrow(() -> new RecursoNoEncontradoException("Paciente", "ID/UsuarioID", req.getPacienteId()));
                });

        if (!paciente.getActivo()) {
            throw new ReglaNegocioException("El paciente no se encuentra activo");
        }

        Medico medico = medicoRepository.findById(req.getMedicoId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", req.getMedicoId()));

        if (!medico.getActivo()) {
            throw new ReglaNegocioException("El médico no se encuentra activo en el centro médico");
        }

        LocalDateTime inicio = req.getFechaHoraInicio();
        LocalDateTime fin = inicio.plusMinutes(medico.getDuracionCitaMinutos());

        // 1. Validar que la fecha no sea en el pasado
        if (inicio.isBefore(LocalDateTime.now())) {
            throw new ReglaNegocioException("No se pueden agendar citas en fechas u horas pasadas");
        }

        // 2. Validar que el médico atienda en ese día y horario
        validarHorarioAtencionMedico(medico.getId(), inicio.toLocalDate(), inicio.toLocalTime(), fin.toLocalTime());

        // 3. Validar que el médico no tenga ya otra cita asignada en ese bloque
        // (Anti-Double Booking)
        if (citaMedicaRepository.existsSolapamientoCitaMedico(medico.getId(), inicio, fin)) {
            throw new ConflictoHorarioException(
                    "El médico seleccionado ya tiene una cita reservada en el horario solicitado: " + inicio);
        }

        // 4. Validar que el paciente no tenga otra cita simultánea
        if (citaMedicaRepository.existsSolapamientoCitaPaciente(paciente.getId(), inicio, fin)) {
            throw new ConflictoHorarioException("El paciente ya cuenta con otra cita activa en ese mismo horario");
        }

        // 5. Generar código alfanumérico legible único para la cita
        String codigoCita = generarCodigoCita(inicio.toLocalDate());

        CitaMedica cita = CitaMedica.builder()
                .codigoCita(codigoCita)
                .paciente(paciente)
                .medico(medico)
                .fechaHoraInicio(inicio)
                .fechaHoraFin(fin)
                .motivo(req.getMotivo().trim())
                .estado(EstadoCita.CONFIRMADA)
                .build();

        CitaMedica guardada = citaMedicaRepository.save(cita);

        // 6. Registrar en la bitácora de auditoría forense
        auditoriaService.registrarEvento(
                guardada.getId(),
                TipoEventoAuditoria.CREACION,
                usuario,
                rol,
                ip,
                null,
                EstadoCita.CONFIRMADA.name(),
                "Agendamiento inicial de cita médica",
                "Código: " + codigoCita + " | Paciente: " + paciente.getDni() + " | Médico ID: " + medico.getId());

        return mapearAResponse(guardada);
    }

    @Transactional
    public CitaResponse cancelarCita(Long citaId, CancelarCitaRequest req, String usuario, String rol, String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        if (cita.getEstado() == EstadoCita.CANCELADA) {
            throw new ReglaNegocioException("La cita ya se encuentra en estado CANCELADA");
        }

        if (cita.getEstado() == EstadoCita.ATENDIDA) {
            throw new ReglaNegocioException("No se puede cancelar una cita médica que ya fue ATENDIDA");
        }

        EstadoCita estadoAnterior = cita.getEstado();
        cita.setEstado(EstadoCita.CANCELADA);
        cita.setMotivoCancelacion(req.getMotivoCancelacion().trim());

        CitaMedica actualizada = citaMedicaRepository.save(cita);

        auditoriaService.registrarEvento(
                actualizada.getId(),
                TipoEventoAuditoria.CANCELACION,
                usuario,
                rol,
                ip,
                estadoAnterior.name(),
                EstadoCita.CANCELADA.name(),
                req.getMotivoCancelacion(),
                "Cancelación de cita código: " + cita.getCodigoCita());

        return mapearAResponse(actualizada);
    }

    @Transactional
    public CitaResponse atenderCita(Long citaId, AtenderCitaRequest req, String usuario, String rol, String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        if (cita.getEstado() == EstadoCita.CANCELADA) {
            throw new ReglaNegocioException("No se puede registrar atención en una cita CANCELADA");
        }

        if (cita.getEstado() == EstadoCita.ATENDIDA) {
            throw new ReglaNegocioException("La cita médica ya fue atendida previamente");
        }

        EstadoCita estadoAnterior = cita.getEstado();
        cita.setEstado(EstadoCita.ATENDIDA);
        cita.setNotasDiagnostico(req.getNotasDiagnostico().trim());

        CitaMedica guardada = citaMedicaRepository.save(cita);

        auditoriaService.registrarEvento(
                guardada.getId(),
                TipoEventoAuditoria.ATENCION,
                usuario,
                rol,
                ip,
                estadoAnterior.name(),
                EstadoCita.ATENDIDA.name(),
                "Cita médica atendida",
                "Notas clínicas y diagnóstico registrados");

        return mapearAResponse(guardada);
    }

    @Transactional
    public CitaResponse reprogramarCita(Long citaId, ReprogramarCitaRequest req, String usuario, String rol,
            String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        if (cita.getEstado() == EstadoCita.CANCELADA || cita.getEstado() == EstadoCita.ATENDIDA) {
            throw new ReglaNegocioException("No se puede reprogramar una cita con estado: " + cita.getEstado());
        }

        LocalDateTime nuevoInicio = req.getNuevaFechaHoraInicio();
        LocalDateTime nuevoFin = nuevoInicio.plusMinutes(cita.getMedico().getDuracionCitaMinutos());

        validarHorarioAtencionMedico(cita.getMedico().getId(), nuevoInicio.toLocalDate(), nuevoInicio.toLocalTime(),
                nuevoFin.toLocalTime());

        if (citaMedicaRepository.existsSolapamientoCitaMedico(cita.getMedico().getId(), nuevoInicio, nuevoFin)) {
            throw new ConflictoHorarioException("El médico ya tiene otra cita en la nueva fecha/hora solicitada");
        }

        LocalDateTime inicioAnterior = cita.getFechaHoraInicio();
        cita.setFechaHoraInicio(nuevoInicio);
        cita.setFechaHoraFin(nuevoFin);

        CitaMedica guardada = citaMedicaRepository.save(cita);

        auditoriaService.registrarEvento(
                guardada.getId(),
                TipoEventoAuditoria.REPROGRAMACION,
                usuario,
                rol,
                ip,
                cita.getEstado().name(),
                cita.getEstado().name(),
                req.getMotivo() != null ? req.getMotivo() : "Reprogramación de cita",
                "Fecha anterior: " + inicioAnterior + " -> Nueva fecha: " + nuevoInicio);

        return mapearAResponse(guardada);
    }

    @Transactional
    public CitaResponse cambiarEstado(Long citaId, CambiarEstadoCitaRequest req, String usuario, String rol, String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        EstadoCita estadoAnterior = cita.getEstado();
        cita.setEstado(req.getNuevoEstado());
        CitaMedica guardada = citaMedicaRepository.save(cita);

        auditoriaService.registrarEvento(
                guardada.getId(),
                TipoEventoAuditoria.CAMBIO_ESTADO,
                usuario,
                rol,
                ip,
                estadoAnterior.name(),
                req.getNuevoEstado().name(),
                req.getMotivo() != null ? req.getMotivo() : "Cambio de estado administrativo",
                "Código: " + guardada.getCodigoCita() + " | De " + estadoAnterior + " a " + req.getNuevoEstado()
        );

        return mapearAResponse(guardada);
    }

    @Transactional
    public CitaResponse reasignarMedico(Long citaId, ReasignarMedicoRequest req, String usuario, String rol, String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        Medico nuevoMedico = medicoRepository.findById(req.getNuevoMedicoId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", req.getNuevoMedicoId()));

        if (!nuevoMedico.getActivo()) {
            throw new ReglaNegocioException("El médico a reasignar no se encuentra activo");
        }

        LocalDateTime inicio = cita.getFechaHoraInicio();
        LocalDateTime fin = inicio.plusMinutes(nuevoMedico.getDuracionCitaMinutos());

        // Validar que el nuevo médico no tenga solapamiento en ese horario
        if (citaMedicaRepository.existsSolapamientoCitaMedico(nuevoMedico.getId(), inicio, fin)) {
            throw new ConflictoHorarioException("El médico " + nuevoMedico.getUsuario().getNombre() + " " + nuevoMedico.getUsuario().getApellido()
                    + " ya cuenta con una cita en el horario " + inicio);
        }

        Medico medicoAnterior = cita.getMedico();
        cita.setMedico(nuevoMedico);
        cita.setFechaHoraFin(fin);
        CitaMedica guardada = citaMedicaRepository.save(cita);

        auditoriaService.registrarEvento(
                guardada.getId(),
                TipoEventoAuditoria.REASIGNACION_MEDICO,
                usuario,
                rol,
                ip,
                cita.getEstado().name(),
                cita.getEstado().name(),
                req.getMotivo() != null ? req.getMotivo() : "Reasignación de médico por resolución de conflictos de agenda",
                "Médico anterior: Dr(a). " + medicoAnterior.getUsuario().getNombre() + " " + medicoAnterior.getUsuario().getApellido()
                        + " -> Nuevo médico: Dr(a). " + nuevoMedico.getUsuario().getNombre() + " " + nuevoMedico.getUsuario().getApellido()
        );

        return mapearAResponse(guardada);
    }

    @Transactional
    public void eliminarCita(Long citaId, String motivo, String usuario, String rol, String ip) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));

        auditoriaService.registrarEvento(
                cita.getId(),
                TipoEventoAuditoria.ELIMINACION,
                usuario,
                rol,
                ip,
                cita.getEstado().name(),
                "ELIMINADA",
                motivo != null ? motivo : "Eliminación de registro de cita por administrador",
                "Cita eliminada: " + cita.getCodigoCita() + " | Paciente: " + cita.getPaciente().getUsuario().getNombre()
        );

        citaMedicaRepository.delete(cita);
    }

    @Transactional(readOnly = true)
    public CitaResponse obtenerPorId(Long citaId) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));
        return mapearAResponse(cita);
    }

    @Transactional(readOnly = true)
    public CitaResponse obtenerPorCodigo(String codigoCita) {
        CitaMedica cita = citaMedicaRepository.findByCodigoCita(codigoCita)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "Código", codigoCita));
        return mapearAResponse(cita);
    }

    @Transactional(readOnly = true)
    public List<CitaResponse> listarPorPaciente(Long pacienteId) {
        Long idReal = pacienteRepository.findById(pacienteId)
                .map(Paciente::getId)
                .or(() -> pacienteRepository.findByUsuarioId(pacienteId).map(Paciente::getId))
                .orElse(pacienteId);

        return citaMedicaRepository.findByPacienteIdOrderByFechaHoraInicioDesc(idReal).stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CitaResponse> listarPorMedicoYFecha(Long medicoId, LocalDate fecha) {
        LocalDateTime inicio = fecha.atStartOfDay();
        LocalDateTime fin = fecha.atTime(LocalTime.MAX);
        return citaMedicaRepository
                .findByMedicoIdAndFechaHoraInicioBetweenOrderByFechaHoraInicioAsc(medicoId, inicio, fin).stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CitaResponse> listarPorEstado(EstadoCita estado) {
        return citaMedicaRepository.findByEstado(estado).stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CitaResponse> listarTodas() {
        return citaMedicaRepository.findAll().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    private void validarHorarioAtencionMedico(Long medicoId, LocalDate fecha, LocalTime inicio, LocalTime fin) {
        DayOfWeek dia = fecha.getDayOfWeek();
        List<HorarioMedico> horarios = horarioMedicoRepository.findByMedicoIdAndDiaSemanaAndActivoTrue(medicoId, dia);

        if (horarios.isEmpty()) {
            throw new ReglaNegocioException("El médico no atiende los días: " + dia);
        }

        boolean dentroDeHorario = horarios.stream()
                .anyMatch(h -> (inicio.equals(h.getHoraInicio()) || inicio.isAfter(h.getHoraInicio())) &&
                        (fin.equals(h.getHoraFin()) || fin.isBefore(h.getHoraFin())));

        if (!dentroDeHorario) {
            throw new ReglaNegocioException("La hora seleccionada (" + inicio + " a " + fin
                    + ") se encuentra fuera del horario de atención del médico");
        }
    }

    @Transactional(readOnly = true)
    public byte[] exportarIcs(Long citaId) {
        CitaMedica cita = citaMedicaRepository.findById(citaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Cita Médica", "ID", citaId));
        return iCalendarService.generarIcsParaCita(cita);
    }

    @Transactional(readOnly = true)
    public byte[] exportarAgendaIcs(Long medicoId, Long pacienteId) {
        List<CitaMedica> citas;
        if (medicoId != null) {
            citas = citaMedicaRepository.findByMedicoIdOrderByFechaHoraInicioAsc(medicoId);
        } else if (pacienteId != null) {
            citas = citaMedicaRepository.findByPacienteIdOrderByFechaHoraInicioDesc(pacienteId);
        } else {
            citas = citaMedicaRepository.findAll();
        }
        return iCalendarService.generarIcsParaCitas(citas, "Centro Médico - Agenda de Citas");
    }

    private String generarCodigoCita(LocalDate fecha) {
        String fechaStr = fecha.format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String aleatorio = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return "CIT-" + fechaStr + "-" + aleatorio;
    }

    private CitaResponse mapearAResponse(CitaMedica c) {
        return CitaResponse.builder()
                .id(c.getId())
                .codigoCita(c.getCodigoCita())
                .pacienteId(c.getPaciente().getId())
                .nombrePaciente(
                        c.getPaciente().getUsuario().getNombre() + " " + c.getPaciente().getUsuario().getApellido())
                .dniPaciente(c.getPaciente().getDni())
                .medicoId(c.getMedico().getId())
                .nombreMedico(c.getMedico().getUsuario().getNombre() + " " + c.getMedico().getUsuario().getApellido())
                .especialidad(c.getMedico().getEspecialidad().getNombre())
                .fechaHoraInicio(c.getFechaHoraInicio())
                .fechaHoraFin(c.getFechaHoraFin())
                .motivo(c.getMotivo())
                .estado(c.getEstado())
                .notasDiagnostico(c.getNotasDiagnostico())
                .motivoCancelacion(c.getMotivoCancelacion())
                .build();
    }
}
