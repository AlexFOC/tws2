package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.EstadoCita;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.centromedico.citas_backend.modelo.CitaMedica;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface DashboardRepository extends JpaRepository<CitaMedica, Long> {

    // ── Conteos básicos ───────────────────────────────────────────────────────

    @Query("SELECT COUNT(c) FROM CitaMedica c WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin")
    long contarCitasPorRango(@Param("inicio") LocalDateTime inicio, @Param("fin") LocalDateTime fin);

    @Query("SELECT COUNT(c) FROM CitaMedica c WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin AND c.estado = :estado")
    long contarCitasPorRangoYEstado(
            @Param("inicio") LocalDateTime inicio,
            @Param("fin") LocalDateTime fin,
            @Param("estado") EstadoCita estado
    );

    // ── Agrupaciones por especialidad ─────────────────────────────────────────

    @Query("""
        SELECT c.medico.especialidad.id, c.medico.especialidad.nombre,
               COUNT(c), 
               SUM(CASE WHEN c.estado = 'ATENDIDA' THEN 1 ELSE 0 END),
               SUM(CASE WHEN c.estado = 'CANCELADA' THEN 1 ELSE 0 END),
               SUM(CASE WHEN c.estado = 'PENDIENTE' OR c.estado = 'CONFIRMADA' THEN 1 ELSE 0 END)
        FROM CitaMedica c
        WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin
        GROUP BY c.medico.especialidad.id, c.medico.especialidad.nombre
        ORDER BY COUNT(c) DESC
    """)
    List<Object[]> contarCitasPorEspecialidad(
            @Param("inicio") LocalDateTime inicio,
            @Param("fin") LocalDateTime fin
    );

    // ── Agrupaciones por médico ───────────────────────────────────────────────

    @Query("""
        SELECT c.medico.id, 
               c.medico.usuario.nombre, c.medico.usuario.apellido,
               c.medico.especialidad.nombre,
               COUNT(c),
               SUM(CASE WHEN c.estado = 'ATENDIDA' THEN 1 ELSE 0 END),
               SUM(CASE WHEN c.estado = 'CANCELADA' THEN 1 ELSE 0 END)
        FROM CitaMedica c
        WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin
        GROUP BY c.medico.id, c.medico.usuario.nombre, c.medico.usuario.apellido, c.medico.especialidad.nombre
        ORDER BY COUNT(c) DESC
    """)
    List<Object[]> contarCitasPorMedico(
            @Param("inicio") LocalDateTime inicio,
            @Param("fin") LocalDateTime fin
    );

    // ── Tendencia por día ─────────────────────────────────────────────────────

    @Query("""
        SELECT CAST(c.fechaHoraInicio AS LocalDate),
               COUNT(c),
               SUM(CASE WHEN c.estado = 'ATENDIDA' THEN 1 ELSE 0 END),
               SUM(CASE WHEN c.estado = 'CANCELADA' THEN 1 ELSE 0 END)
        FROM CitaMedica c
        WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin
        GROUP BY CAST(c.fechaHoraInicio AS LocalDate)
        ORDER BY CAST(c.fechaHoraInicio AS LocalDate) ASC
    """)
    List<Object[]> contarCitasPorDia(
            @Param("inicio") LocalDateTime inicio,
            @Param("fin") LocalDateTime fin
    );

    // ── Horas de mayor demanda ────────────────────────────────────────────────

    @Query("""
        SELECT FUNCTION('HOUR', c.fechaHoraInicio), COUNT(c)
        FROM CitaMedica c
        WHERE c.fechaHoraInicio BETWEEN :inicio AND :fin
          AND c.estado <> 'CANCELADA'
        GROUP BY FUNCTION('HOUR', c.fechaHoraInicio)
        ORDER BY FUNCTION('HOUR', c.fechaHoraInicio) ASC
    """)
    List<Object[]> contarCitasPorHora(
            @Param("inicio") LocalDateTime inicio,
            @Param("fin") LocalDateTime fin
    );

    // ── Totales globales ──────────────────────────────────────────────────────

    @Query("SELECT COUNT(DISTINCT c.paciente.id) FROM CitaMedica c WHERE c.estado = 'ATENDIDA'")
    long contarPacientesAtendidosTotales();

    @Query("SELECT COUNT(m) FROM Medico m WHERE m.activo = true")
    long contarMedicosActivos();

    @Query("SELECT COUNT(p) FROM Paciente p WHERE p.activo = true")
    long contarPacientesActivos();

    @Query("SELECT COUNT(e) FROM Especialidad e WHERE e.activa = true")
    long contarEspecialidadesActivas();
}
