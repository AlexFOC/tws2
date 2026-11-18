package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.dto.MedicoDTOs.*;
import com.centromedico.citas_backend.excepcion.RecursoNoEncontradoException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.*;
import com.centromedico.citas_backend.repositorio.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MedicoService {

    private final MedicoRepository medicoRepository;
    private final EspecialidadRepository especialidadRepository;
    private final UsuarioRepository usuarioRepository;
    private final HorarioMedicoRepository horarioMedicoRepository;
    private final CitaMedicaRepository citaMedicaRepository;

    @Transactional
    public MedicoResponse crearMedico(CrearMedicoRequest req) {
        Usuario usuario = usuarioRepository.findById(req.getUsuarioId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario", "ID", req.getUsuarioId()));

        if (usuario.getRol() != Rol.ROLE_MEDICO) {
            throw new ReglaNegocioException("El usuario seleccionado no tiene el rol ROLE_MEDICO");
        }

        if (medicoRepository.findByUsuarioId(req.getUsuarioId()).isPresent()) {
            throw new ReglaNegocioException("El usuario ya se encuentra registrado como médico");
        }

        if (medicoRepository.existsByNumeroColegiatura(req.getNumeroColegiatura().trim())) {
            throw new ReglaNegocioException("El número de colegiatura ya está registrado en el sistema");
        }

        Especialidad esp = especialidadRepository.findById(req.getEspecialidadId())
                .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", req.getEspecialidadId()));

        Medico medico = Medico.builder()
                .usuario(usuario)
                .especialidad(esp)
                .numeroColegiatura(req.getNumeroColegiatura().trim())
                .duracionCitaMinutos(req.getDuracionCitaMinutos() != null ? req.getDuracionCitaMinutos() : 30)
                .consultorio(req.getConsultorio())
                .activo(true)
                .build();

        return mapearAResponse(medicoRepository.save(medico));
    }

    @Transactional(readOnly = true)
    public MedicoResponse obtenerPorId(Long id) {
        Medico medico = medicoRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", id));
        return mapearAResponse(medico);
    }

    @Transactional(readOnly = true)
    public List<MedicoResponse> listarTodos() {
        return medicoRepository.findAll().stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MedicoResponse> listarPorEspecialidad(Long especialidadId) {
        return medicoRepository.findByEspecialidadIdAndActivoTrue(especialidadId).stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional
    public MedicoResponse actualizarMedico(Long id, ActualizarMedicoRequest req) {
        Medico medico = medicoRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", id));

        if (!medico.getEspecialidad().getId().equals(req.getEspecialidadId())) {
            Especialidad nuevaEsp = especialidadRepository.findById(req.getEspecialidadId())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Especialidad", "ID", req.getEspecialidadId()));
            medico.setEspecialidad(nuevaEsp);
        }

        if (req.getDuracionCitaMinutos() != null) {
            medico.setDuracionCitaMinutos(req.getDuracionCitaMinutos());
        }
        medico.setConsultorio(req.getConsultorio());
        if (req.getActivo() != null) {
            medico.setActivo(req.getActivo());
        }

        return mapearAResponse(medicoRepository.save(medico));
    }

    @Transactional
    public List<HorarioResponse> configurarHorarios(Long medicoId, List<HorarioRequest> nuevosHorarios) {
        Medico medico = medicoRepository.findById(medicoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", medicoId));

        // Desactivar horarios antiguos
        List<HorarioMedico> actuales = horarioMedicoRepository.findByMedicoIdAndActivoTrue(medicoId);
        actuales.forEach(h -> h.setActivo(false));
        horarioMedicoRepository.saveAll(actuales);

        List<HorarioMedico> creados = new ArrayList<>();
        for (HorarioRequest hReq : nuevosHorarios) {
            if (hReq.getHoraFin().isBefore(hReq.getHoraInicio()) || hReq.getHoraFin().equals(hReq.getHoraInicio())) {
                throw new ReglaNegocioException(
                        "La hora de fin debe ser posterior a la hora de inicio para el día: " + hReq.getDiaSemana());
            }

            HorarioMedico horario = HorarioMedico.builder()
                    .medico(medico)
                    .diaSemana(hReq.getDiaSemana())
                    .horaInicio(hReq.getHoraInicio())
                    .horaFin(hReq.getHoraFin())
                    .activo(true)
                    .build();
            creados.add(horario);
        }

        return horarioMedicoRepository.saveAll(creados).stream()
                .map(this::mapearHorarioAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<HorarioResponse> obtenerHorarios(Long medicoId) {
        return horarioMedicoRepository.findByMedicoIdAndActivoTrue(medicoId).stream()
                .map(this::mapearHorarioAResponse)
                .toList();
    }

    /**
     * Calcula los turnos de atención y su disponibilidad para una fecha específica.
     */
    @Transactional(readOnly = true)
    public List<SlotDisponibleResponse> obtenerSlotsDisponibles(Long medicoId, LocalDate fecha) {
        Medico medico = medicoRepository.findById(medicoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Médico", "ID", medicoId));

        DayOfWeek diaSemana = fecha.getDayOfWeek();
        List<HorarioMedico> horarios = horarioMedicoRepository.findByMedicoIdAndDiaSemanaAndActivoTrue(medicoId,
                diaSemana);

        if (horarios.isEmpty()) {
            return List.of(); // El médico no atiende este día
        }

        // Obtener citas ya agendadas ese día para ese médico
        LocalDateTime inicioDia = fecha.atStartOfDay();
        LocalDateTime finDia = fecha.atTime(LocalTime.MAX);
        List<CitaMedica> citasDelDia = citaMedicaRepository
                .findByMedicoIdAndFechaHoraInicioBetweenOrderByFechaHoraInicioAsc(medicoId, inicioDia, finDia)
                .stream()
                .filter(c -> c.getEstado() != EstadoCita.CANCELADA)
                .toList();

        List<SlotDisponibleResponse> slots = new ArrayList<>();
        int duracion = medico.getDuracionCitaMinutos();

        for (HorarioMedico hm : horarios) {
            LocalTime actual = hm.getHoraInicio();
            while (actual.plusMinutes(duracion).isBefore(hm.getHoraFin())
                    || actual.plusMinutes(duracion).equals(hm.getHoraFin())) {
                LocalTime slotInicio = actual;
                LocalTime slotFin = actual.plusMinutes(duracion);
                LocalDateTime slotFechaInicio = fecha.atTime(slotInicio);
                LocalDateTime slotFechaFin = fecha.atTime(slotFin);

                // Verificar si se solapa con una cita existente
                boolean ocupado = citasDelDia.stream().anyMatch(c -> c.getFechaHoraInicio().isBefore(slotFechaFin)
                        && c.getFechaHoraFin().isAfter(slotFechaInicio));

                slots.add(SlotDisponibleResponse.builder()
                        .horaInicio(slotInicio)
                        .horaFin(slotFin)
                        .disponible(!ocupado)
                        .build());

                actual = actual.plusMinutes(duracion);
            }
        }

        return slots;
    }

    private MedicoResponse mapearAResponse(Medico m) {
        return MedicoResponse.builder()
                .id(m.getId())
                .usuarioId(m.getUsuario().getId())
                .nombreCompleto(m.getUsuario().getNombre() + " " + m.getUsuario().getApellido())
                .email(m.getUsuario().getEmail())
                .especialidadId(m.getEspecialidad().getId())
                .nombreEspecialidad(m.getEspecialidad().getNombre())
                .numeroColegiatura(m.getNumeroColegiatura())
                .duracionCitaMinutos(m.getDuracionCitaMinutos())
                .consultorio(m.getConsultorio())
                .activo(m.getActivo())
                .build();
    }

    private HorarioResponse mapearHorarioAResponse(HorarioMedico h) {
        return HorarioResponse.builder()
                .id(h.getId())
                .diaSemana(h.getDiaSemana())
                .horaInicio(h.getHoraInicio())
                .horaFin(h.getHoraFin())
                .activo(h.getActivo())
                .build();
    }
}
