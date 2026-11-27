package com.centromedico.citas_backend.controlador;

import com.centromedico.citas_backend.dto.DashboardDTOs.*;
import com.centromedico.citas_backend.servicio.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    /**
     * Resumen completo del dashboard para la carga inicial del panel.
     * GET /api/v1/dashboard/resumen
     */
    @GetMapping("/resumen")
    public ResponseEntity<ResumenDashboardResponse> obtenerResumen() {
        return ResponseEntity.ok(dashboardService.obtenerResumenCompleto());
    }

    /**
     * KPIs: indicadores clave del día y del mes.
     * GET /api/v1/dashboard/kpis
     */
    @GetMapping("/kpis")
    public ResponseEntity<KpiResponse> obtenerKpis() {
        return ResponseEntity.ok(dashboardService.obtenerKpis());
    }

    /**
     * Distribución de citas por especialidad médica.
     * GET /api/v1/dashboard/por-especialidad?meses=3
     */
    @GetMapping("/por-especialidad")
    public ResponseEntity<List<CitasPorEspecialidadResponse>> citasPorEspecialidad(
            @RequestParam(defaultValue = "3") int meses) {
        return ResponseEntity.ok(dashboardService.obtenerCitasPorEspecialidad(meses));
    }

    /**
     * Top 10 médicos con mayor cantidad de citas atendidas.
     * GET /api/v1/dashboard/top-medicos?meses=3
     */
    @GetMapping("/top-medicos")
    public ResponseEntity<List<CitasPorMedicoResponse>> topMedicos(
            @RequestParam(defaultValue = "3") int meses) {
        return ResponseEntity.ok(dashboardService.obtenerTopMedicos(meses));
    }

    /**
     * Tendencia diaria de citas (gráfico de línea o barras).
     * GET /api/v1/dashboard/tendencia-diaria?dias=30
     */
    @GetMapping("/tendencia-diaria")
    public ResponseEntity<List<CitasPorDiaResponse>> tendenciaDiaria(
            @RequestParam(defaultValue = "30") int dias) {
        return ResponseEntity.ok(dashboardService.obtenerTendenciaDiaria(dias));
    }

    /**
     * Horas de mayor demanda de citas (mapa de calor horario).
     * GET /api/v1/dashboard/horas-pico?meses=3
     */
    @GetMapping("/horas-pico")
    public ResponseEntity<List<HorasPicoResponse>> horasPico(
            @RequestParam(defaultValue = "3") int meses) {
        return ResponseEntity.ok(dashboardService.obtenerHorasPico(meses));
    }

    /**
     * Estado operativo del backend en tiempo real (Salud, JVM, MySQL, Uptime).
     * GET /api/v1/dashboard/estado-operativo
     */
    @GetMapping("/estado-operativo")
    public ResponseEntity<EstadoOperativoBackendResponse> estadoOperativo() {
        return ResponseEntity.ok(dashboardService.obtenerEstadoOperativo());
    }

    /**
     * Registro de errores controlados capturados por el manejador global.
     * GET /api/v1/dashboard/logs-errores
     */
    @GetMapping("/logs-errores")
    public ResponseEntity<List<ErrorLogDTO>> logsErrores() {
        return ResponseEntity.ok(dashboardService.obtenerLogsErrores());
    }
}
