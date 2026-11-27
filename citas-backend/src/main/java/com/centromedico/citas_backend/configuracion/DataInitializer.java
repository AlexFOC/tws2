package com.centromedico.citas_backend.configuracion;

import com.centromedico.citas_backend.modelo.*;
import com.centromedico.citas_backend.repositorio.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Inicializador automático de datos semilla para el entorno de desarrollo y primera ejecución.
 */
@Slf4j
@Configuration
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UsuarioRepository usuarioRepository;
    private final EspecialidadRepository especialidadRepository;
    private final MedicoRepository medicoRepository;
    private final HorarioMedicoRepository horarioMedicoRepository;
    private final PacienteRepository pacienteRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        log.info("Verificando e inicializando datos semilla del Centro Médico...");

        // 1. Especialidades
        Especialidad cardio = crearEspecialidadSiNoExiste("Cardiología", "Diagnóstico y tratamiento de afecciones cardíacas");
        Especialidad pedia = crearEspecialidadSiNoExiste("Pediatría", "Atención médica integral para niños y adolescentes");
        Especialidad derma = crearEspecialidadSiNoExiste("Dermatología", "Especialidad dedicada al cuidado de la piel");
        crearEspecialidadSiNoExiste("Medicina General", "Atención primaria preventiva y diagnóstico general");
        crearEspecialidadSiNoExiste("Traumatología", "Tratamiento de lesiones óseas y articulares");

        // 2. Usuario Administrador (admin@centromedico.com / ClaveSegura123)
        if (!usuarioRepository.existsByEmail("admin@centromedico.com")) {
            Usuario admin = Usuario.builder()
                    .nombre("Administrador")
                    .apellido("Principal")
                    .email("admin@centromedico.com")
                    .passwordHash(passwordEncoder.encode("ClaveSegura123"))
                    .rol(Rol.ROLE_ADMIN)
                    .activo(true)
                    .build();
            usuarioRepository.save(admin);
            log.info("Usuario Administrador creado: admin@centromedico.com / ClaveSegura123");
        }

        // 3. Usuario y Perfil Médico (medico@centromedico.com / ClaveSegura123)
        Usuario userMedico = usuarioRepository.findByEmail("medico@centromedico.com").orElse(null);
        if (userMedico == null) {
            userMedico = Usuario.builder()
                    .nombre("Dr. Carlos")
                    .apellido("Gómez")
                    .email("medico@centromedico.com")
                    .passwordHash(passwordEncoder.encode("ClaveSegura123"))
                    .rol(Rol.ROLE_MEDICO)
                    .activo(true)
                    .build();
            usuarioRepository.save(userMedico);
        }

        if (medicoRepository.count() == 0) {
            Medico medico = Medico.builder()
                    .usuario(userMedico)
                    .especialidad(cardio)
                    .numeroColegiatura("CMP-54321")
                    .duracionCitaMinutos(30)
                    .consultorio("Cons-101")
                    .activo(true)
                    .build();
            medicoRepository.save(medico);

            // Horarios para el médico: Lunes a Viernes 08:00 a 14:00
            List<DayOfWeek> diasSemana = List.of(
                    DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY, DayOfWeek.FRIDAY
            );
            for (DayOfWeek dia : diasSemana) {
                horarioMedicoRepository.save(HorarioMedico.builder()
                        .medico(medico)
                        .diaSemana(dia)
                        .horaInicio(LocalTime.of(8, 0))
                        .horaFin(LocalTime.of(14, 0))
                        .activo(true)
                        .build());
            }
            log.info("Médico semilla creado: medico@centromedico.com / ClaveSegura123 (Cardiología)");
        }

        // 4. Usuario y Perfil Paciente (paciente@centromedico.com / ClaveSegura123)
        Usuario userPaciente = usuarioRepository.findByEmail("paciente@centromedico.com").orElse(null);
        if (userPaciente == null) {
            userPaciente = Usuario.builder()
                    .nombre("Juan")
                    .apellido("Pérez")
                    .email("paciente@centromedico.com")
                    .passwordHash(passwordEncoder.encode("ClaveSegura123"))
                    .rol(Rol.ROLE_PACIENTE)
                    .activo(true)
                    .build();
            usuarioRepository.save(userPaciente);
        }

        if (pacienteRepository.count() == 0) {
            Paciente paciente = Paciente.builder()
                    .usuario(userPaciente)
                    .dni("12345678")
                    .telefono("+51987654321")
                    .fechaNacimiento(LocalDate.of(1990, 8, 20))
                    .direccion("Av. Salud 456, Lima")
                    .numeroHistorialClinico("HC-00000001")
                    .activo(true)
                    .build();
            pacienteRepository.save(paciente);
            log.info("Paciente semilla creado: paciente@centromedico.com / ClaveSegura123");
        }

        log.info("¡Datos semilla verificados exitosamente!");
    }

    private Especialidad crearEspecialidadSiNoExiste(String nombre, String descripcion) {
        return especialidadRepository.findByNombre(nombre)
                .orElseGet(() -> especialidadRepository.save(Especialidad.builder()
                        .nombre(nombre)
                        .descripcion(descripcion)
                        .activa(true)
                        .build()));
    }
}
