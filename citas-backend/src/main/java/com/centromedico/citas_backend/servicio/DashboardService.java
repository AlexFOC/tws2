package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.dto.DashboardDTOs.*;
import com.centromedico.citas_backend.modelo.EstadoCita;
import com.centromedico.citas_backend.repositorio.DashboardRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class DashboardService {

    private final DashboardRepository dashboardRepository;

    @Transactional(readOnly = true)
    public KpiResponse obtenerKpis() {
        LocalDate hoy = LocalDate.now();
        LocalDateTime inicioDia = hoy.atStartOfDay();
        LocalDateTime finDia = hoy.atTime(LocalTime.MAX);

        // Mes actual
        LocalDateTime inicioMes = hoy.withDayOfMonth(1).atStartOfDay();
        LocalDateTime finMes = hoy.atTime(LocalTime.MAX);

        // Citas hoy
        long citasHoy = dashboardRepository.contarCitasPorRango(inicioDia, finDia);
        long pendientesHoy = dashboardRepository.contarCitasPorRangoYEstado(inicioDia, finDia, EstadoCita.PENDIENTE)
                + dashboardRepository.contarCitasPorRangoYEstado(inicioDia, finDia, EstadoCita.CONFIRMADA);
        long atendidasHoy = dashboardRepository.contarCitasPorRangoYEstado(inicioDia, finDia, EstadoCita.ATENDIDA);
        long canceladasHoy = dashboardRepository.contarCitasPorRangoYEstado(inicioDia, finDia, EstadoCita.CANCELADA);

        // Mes
        long citasMes = dashboardRepository.contarCitasPorRango(inicioMes, finMes);
        long atendidasMes = dashboardRepository.contarCitasPorRangoYEstado(inicioMes, finMes, EstadoCita.ATENDIDA);
        long canceladasMes = dashboardRepository.contarCitasPorRangoYEstado(inicioMes, finMes, EstadoCita.CANCELADA);
        long noAsistioMes = dashboardRepository.contarCitasPorRangoYEstado(inicioMes, finMes, EstadoCita.NO_ASISTIO);

        // Globales
        long totalMedicos = dashboardRepository.contarMedicosActivos();
        long totalPacientes = dashboardRepository.contarPacientesActivos();
        long totalEspecialidades = dashboardRepository.contarEspecialidadesActivas();
        long totalCitas = dashboardRepository.count();

        // Tasas
        double tasaOcupacion = citasMes > 0
                ? Math.round((double) atendidasMes / citasMes * 1000.0) / 10.0 : 0.0;
        double tasaCancelacion = citasMes > 0
                ? Math.round((double) canceladasMes / citasMes * 1000.0) / 10.0 : 0.0;
        double tasaNoAsistio = citasMes > 0
                ? Math.round((double) noAsistioMes / citasMes * 1000.0) / 10.0 : 0.0;

        return KpiResponse.builder()
                .citasHoy(citasHoy)
                .citasPendientesHoy(pendientesHoy)
                .citasAtendidas(atendidasHoy)
                .citasCanceladasHoy(canceladasHoy)
                .citasMes(citasMes)
                .citasAtendidasMes(atendidasMes)
                .citasCanceladasMes(canceladasMes)
                .totalCitas(totalCitas)
                .totalMedicosActivos(totalMedicos)
                .totalPacientesActivos(totalPacientes)
                .totalEspecialidades(totalEspecialidades)
                .tasaOcupacion(tasaOcupacion)
                .tasaCancelacion(tasaCancelacion)
                .tasaNoAsistio(tasaNoAsistio)
                .build();
    }

    @Transactional(readOnly = true)
    public List<CitasPorEspecialidadResponse> obtenerCitasPorEspecialidad(int meses) {
        LocalDateTime inicio = LocalDate.now().minusMonths(meses).atStartOfDay();
        LocalDateTime fin = LocalDate.now().atTime(LocalTime.MAX);

        return dashboardRepository.contarCitasPorEspecialidad(inicio, fin).stream()
                .map(row -> CitasPorEspecialidadResponse.builder()
                        .especialidadId(((Number) row[0]).longValue())
                        .nombreEspecialidad((String) row[1])
                        .totalCitas(((Number) row[2]).longValue())
                        .citasAtendidas(((Number) row[3]).longValue())
                        .citasCanceladas(((Number) row[4]).longValue())
                        .citasPendientes(((Number) row[5]).longValue())
                        .build())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CitasPorMedicoResponse> obtenerTopMedicos(int meses) {
        LocalDateTime inicio = LocalDate.now().minusMonths(meses).atStartOfDay();
        LocalDateTime fin = LocalDate.now().atTime(LocalTime.MAX);

        return dashboardRepository.contarCitasPorMedico(inicio, fin).stream()
                .limit(10)
                .map(row -> {
                    long total = ((Number) row[4]).longValue();
                    long atendidas = ((Number) row[5]).longValue();
                    double tasa = total > 0 ? Math.round((double) atendidas / total * 1000.0) / 10.0 : 0.0;
                    return CitasPorMedicoResponse.builder()
                            .medicoId(((Number) row[0]).longValue())
                            .nombreMedico(row[1] + " " + row[2])
                            .especialidad((String) row[3])
                            .totalCitas(total)
                            .citasAtendidas(atendidas)
                            .citasCanceladas(((Number) row[6]).longValue())
                            .tasaAsistencia(tasa)
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<CitasPorDiaResponse> obtenerTendenciaDiaria(int dias) {
        LocalDateTime inicio = LocalDate.now().minusDays(dias).atStartOfDay();
        LocalDateTime fin = LocalDate.now().atTime(LocalTime.MAX);

        return dashboardRepository.contarCitasPorDia(inicio, fin).stream()
                .map(row -> CitasPorDiaResponse.builder()
                        .fecha((LocalDate) row[0])
                        .totalCitas(((Number) row[1]).longValue())
                        .citasAtendidas(((Number) row[2]).longValue())
                        .citasCanceladas(((Number) row[3]).longValue())
                        .build())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<HorasPicoResponse> obtenerHorasPico(int meses) {
        LocalDateTime inicio = LocalDate.now().minusMonths(meses).atStartOfDay();
        LocalDateTime fin = LocalDate.now().atTime(LocalTime.MAX);

        return dashboardRepository.contarCitasPorHora(inicio, fin).stream()
                .map(row -> {
                    int hora = ((Number) row[0]).intValue();
                    String franja = String.format("%02d:00 - %02d:00", hora, hora + 1);
                    return HorasPicoResponse.builder()
                            .franjaHoraria(franja)
                            .totalCitas(((Number) row[1]).longValue())
                            .build();
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public ResumenDashboardResponse obtenerResumenCompleto() {
        return ResumenDashboardResponse.builder()
                .kpis(obtenerKpis())
                .citasPorEspecialidad(obtenerCitasPorEspecialidad(3))
                .topMedicos(obtenerTopMedicos(3))
                .citasUltimosMeses(obtenerTendenciaDiaria(30))
                .horasPico(obtenerHorasPico(3))
                .estadoOperativo(obtenerEstadoOperativo())
                .build();
    }

    public EstadoOperativoBackendResponse obtenerEstadoOperativo() {
        Runtime runtime = Runtime.getRuntime();
        long maxMem = runtime.maxMemory() / (1024 * 1024);
        long totalMem = runtime.totalMemory() / (1024 * 1024);
        long freeMem = runtime.freeMemory() / (1024 * 1024);
        long usedMem = totalMem - freeMem;
        double pct = maxMem > 0 ? Math.round(((double) usedMem / maxMem * 100.0) * 10.0) / 10.0 : 0.0;

        long uptimeSec = java.lang.management.ManagementFactory.getRuntimeMXBean().getUptime() / 1000;
        long horas = uptimeSec / 3600;
        long mins = (uptimeSec % 3600) / 60;
        long segs = uptimeSec % 60;
        String tiempoActivo = String.format("%02dh %02dm %02ds", horas, mins, segs);

        return EstadoOperativoBackendResponse.builder()
                .estadoGeneral("OPERATIVO_HEALTHY")
                .baseDatosEstado("CONECTADO_ACTIVO")
                .baseDatosMotor("MySQL 8.0 (Pool HikariCP)")
                .memoriaJvmUsadaMb(usedMem)
                .memoriaJvmMaxMb(maxMem)
                .porcentajeMemoriaUsada(pct)
                .hilosJvmActivos(Thread.activeCount())
                .uptimeSegundos(uptimeSec)
                .tiempoActivoFormateado(tiempoActivo)
                .versionJava(System.getProperty("java.version"))
                .versionSpringBoot("3.4.2")
                .totalErroresControlados(com.centromedico.citas_backend.excepcion.GlobalExceptionHandler.obtenerTotalErrores())
                .build();
    }

    public List<ErrorLogDTO> obtenerLogsErrores() {
        return com.centromedico.citas_backend.excepcion.GlobalExceptionHandler.obtenerUltimosErrores();
    }
}
