package com.centromedico.citas_backend;

import com.centromedico.citas_backend.auditoria.AuditoriaCita;
import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import com.centromedico.citas_backend.dto.CitaDTOs.AgendarCitaRequest;
import com.centromedico.citas_backend.dto.CitaDTOs.AtenderCitaRequest;
import com.centromedico.citas_backend.dto.CitaDTOs.CancelarCitaRequest;
import com.centromedico.citas_backend.dto.CitaDTOs.CitaResponse;
import com.centromedico.citas_backend.dto.MedicoDTOs.HorarioRequest;
import com.centromedico.citas_backend.excepcion.ConflictoHorarioException;
import com.centromedico.citas_backend.excepcion.ReglaNegocioException;
import com.centromedico.citas_backend.modelo.*;
import com.centromedico.citas_backend.repositorio.*;
import com.centromedico.citas_backend.servicio.CitaService;
import com.centromedico.citas_backend.servicio.MedicoService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class CitaServiceIntegrationTest {

    @Autowired
    private CitaService citaService;

    @Autowired
    private MedicoService medicoService;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private EspecialidadRepository especialidadRepository;

    @Autowired
    private MedicoRepository medicoRepository;

    @Autowired
    private PacienteRepository pacienteRepository;

    @Autowired
    private AuditoriaCitaRepository auditoriaCitaRepository;

    private Medico medico;
    private Paciente paciente;

    @BeforeEach
    void setUp() {
        // Crear Especialidad
        Especialidad esp = especialidadRepository.save(Especialidad.builder()
                .nombre("Cardiologia Test " + System.currentTimeMillis())
                .descripcion("Pruebas de cardiología")
                .activa(true)
                .build());

        // Crear Usuario Médico
        Usuario usuarioMedico = usuarioRepository.save(Usuario.builder()
                .nombre("Dr. Roberto")
                .apellido("Navarro")
                .email("roberto.navarro" + System.currentTimeMillis() + "@centromedico.com")
                .passwordHash("hash")
                .rol(Rol.ROLE_MEDICO)
                .activo(true)
                .build());

        // Crear Médico
        medico = medicoRepository.save(Medico.builder()
                .usuario(usuarioMedico)
                .especialidad(esp)
                .numeroColegiatura("COL-" + System.currentTimeMillis())
                .duracionCitaMinutos(30)
                .consultorio("Cons-201")
                .activo(true)
                .build());

        // Configurar Horario: Lunes a Viernes de 08:00 a 14:00
        List<HorarioRequest> horarios = List.of(
                HorarioRequest.builder().diaSemana(DayOfWeek.MONDAY).horaInicio(LocalTime.of(8, 0)).horaFin(LocalTime.of(14, 0)).build(),
                HorarioRequest.builder().diaSemana(DayOfWeek.TUESDAY).horaInicio(LocalTime.of(8, 0)).horaFin(LocalTime.of(14, 0)).build(),
                HorarioRequest.builder().diaSemana(DayOfWeek.WEDNESDAY).horaInicio(LocalTime.of(8, 0)).horaFin(LocalTime.of(14, 0)).build(),
                HorarioRequest.builder().diaSemana(DayOfWeek.THURSDAY).horaInicio(LocalTime.of(8, 0)).horaFin(LocalTime.of(14, 0)).build(),
                HorarioRequest.builder().diaSemana(DayOfWeek.FRIDAY).horaInicio(LocalTime.of(8, 0)).horaFin(LocalTime.of(14, 0)).build()
        );
        medicoService.configurarHorarios(medico.getId(), horarios);

        // Crear Usuario Paciente
        Usuario usuarioPaciente = usuarioRepository.save(Usuario.builder()
                .nombre("Lucia")
                .apellido("Mendez")
                .email("lucia.mendez" + System.currentTimeMillis() + "@gmail.com")
                .passwordHash("hash")
                .rol(Rol.ROLE_PACIENTE)
                .activo(true)
                .build());

        // Crear Paciente
        paciente = pacienteRepository.save(Paciente.builder()
                .usuario(usuarioPaciente)
                .dni("DNI-" + System.currentTimeMillis())
                .telefono("+51987654321")
                .fechaNacimiento(LocalDate.of(1995, 5, 12))
                .numeroHistorialClinico("HC-" + System.currentTimeMillis())
                .activo(true)
                .build());
    }

    @Test
    @DisplayName("Debe agendar una cita correctamente y registrar evento en auditoría")
    void debeAgendarCitaConAuditoria() {
        // Próximo lunes a las 09:00
        LocalDate proximoLunes = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        LocalDateTime fechaCita = proximoLunes.atTime(9, 0);

        AgendarCitaRequest req = AgendarCitaRequest.builder()
                .pacienteId(paciente.getId())
                .medicoId(medico.getId())
                .fechaHoraInicio(fechaCita)
                .motivo("Consulta de chequeo preventivo general")
                .build();

        CitaResponse response = citaService.agendarCita(req, "paciente@test.com", "ROLE_PACIENTE", "192.168.1.10");

        assertNotNull(response.getId());
        assertNotNull(response.getCodigoCita());
        assertTrue(response.getCodigoCita().startsWith("CIT-"));
        assertEquals(EstadoCita.CONFIRMADA, response.getEstado());
        assertEquals("Lucia Mendez", response.getNombrePaciente());
        assertEquals("Dr. Roberto Navarro", response.getNombreMedico());

        // Verificar que se registró en Auditoría
        List<AuditoriaCita> eventos = auditoriaCitaRepository.findByCitaIdOrderByFechaHoraDesc(response.getId());
        assertFalse(eventos.isEmpty());
        assertEquals(TipoEventoAuditoria.CREACION, eventos.get(0).getTipoEvento());
        assertEquals("192.168.1.10", eventos.get(0).getIpOrigen());
    }

    @Test
    @DisplayName("Debe evitar el Double-Booking: rechazar dos citas en el mismo horario para el mismo médico")
    void debePrevenirDoubleBooking() {
        LocalDate proximoMartes = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.TUESDAY));
        LocalDateTime fechaCita = proximoMartes.atTime(10, 0);

        AgendarCitaRequest req1 = AgendarCitaRequest.builder()
                .pacienteId(paciente.getId())
                .medicoId(medico.getId())
                .fechaHoraInicio(fechaCita)
                .motivo("Primera cita agendada")
                .build();

        citaService.agendarCita(req1, "paciente1", "ROLE_PACIENTE", "127.0.0.1");

        // Intentar agendar en la misma franja
        AgendarCitaRequest reqSolapada = AgendarCitaRequest.builder()
                .pacienteId(paciente.getId())
                .medicoId(medico.getId())
                .fechaHoraInicio(fechaCita)
                .motivo("Intento de agendamiento duplicado en el mismo horario")
                .build();

        assertThrows(ConflictoHorarioException.class, () ->
                citaService.agendarCita(reqSolapada, "paciente2", "ROLE_PACIENTE", "127.0.0.1")
        );
    }

    @Test
    @DisplayName("Debe rechazar citas en días u horas en las que el médico no atiende")
    void debeRechazarCitaFueraDeHorario() {
        // Próximo domingo a las 10:00 (el médico no atiende domingos)
        LocalDate proximoDomingo = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.SUNDAY));
        LocalDateTime fechaInvalida = proximoDomingo.atTime(10, 0);

        AgendarCitaRequest req = AgendarCitaRequest.builder()
                .pacienteId(paciente.getId())
                .medicoId(medico.getId())
                .fechaHoraInicio(fechaInvalida)
                .motivo("Consulta domingo no disponible")
                .build();

        assertThrows(ReglaNegocioException.class, () ->
                citaService.agendarCita(req, "paciente", "ROLE_PACIENTE", "127.0.0.1")
        );
    }

    @Test
    @DisplayName("Debe cancelar una cita y registrar la auditoría de cancelación")
    void debeCancelarCitaCorrectamente() {
        LocalDate proximoMiercoles = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.WEDNESDAY));
        LocalDateTime fechaCita = proximoMiercoles.atTime(11, 0);

        CitaResponse cita = citaService.agendarCita(
                AgendarCitaRequest.builder()
                        .pacienteId(paciente.getId())
                        .medicoId(medico.getId())
                        .fechaHoraInicio(fechaCita)
                        .motivo("Cita que sera cancelada")
                        .build(),
                "paciente", "ROLE_PACIENTE", "127.0.0.1"
        );

        CancelarCitaRequest cancelacion = CancelarCitaRequest.builder()
                .motivoCancelacion("Viaje imprevisto de trabajo")
                .build();

        CitaResponse cancelada = citaService.cancelarCita(cita.getId(), cancelacion, "paciente", "ROLE_PACIENTE", "127.0.0.1");

        assertEquals(EstadoCita.CANCELADA, cancelada.getEstado());
        assertEquals("Viaje imprevisto de trabajo", cancelada.getMotivoCancelacion());

        // Verificar bitácora de auditoría
        List<AuditoriaCita> eventos = auditoriaCitaRepository.findByCitaIdOrderByFechaHoraDesc(cita.getId());
        assertEquals(2, eventos.size());
        assertEquals(TipoEventoAuditoria.CANCELACION, eventos.get(0).getTipoEvento());
    }

    @Test
    @DisplayName("Debe atender la cita y registrar notas de diagnóstico")
    void debeAtenderCitaConDiagnostico() {
        LocalDate proximoJueves = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.THURSDAY));
        LocalDateTime fechaCita = proximoJueves.atTime(8, 30);

        CitaResponse cita = citaService.agendarCita(
                AgendarCitaRequest.builder()
                        .pacienteId(paciente.getId())
                        .medicoId(medico.getId())
                        .fechaHoraInicio(fechaCita)
                        .motivo("Dolor de cabeza recurrente")
                        .build(),
                "paciente", "ROLE_PACIENTE", "127.0.0.1"
        );

        AtenderCitaRequest atencion = AtenderCitaRequest.builder()
                .notasDiagnostico("Presión arterial normal. Se receta analgésico por 3 días y descanso.")
                .build();

        CitaResponse atendida = citaService.atenderCita(cita.getId(), atencion, "dr.roberto", "ROLE_MEDICO", "10.0.0.5");

        assertEquals(EstadoCita.ATENDIDA, atendida.getEstado());
        assertTrue(atendida.getNotasDiagnostico().contains("Presión arterial normal"));

        // No se puede volver a atender
        assertThrows(ReglaNegocioException.class, () ->
                citaService.atenderCita(cita.getId(), atencion, "dr.roberto", "ROLE_MEDICO", "10.0.0.5")
        );
    }
}
