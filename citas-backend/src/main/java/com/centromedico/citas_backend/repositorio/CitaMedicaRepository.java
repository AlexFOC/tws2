package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.CitaMedica;
import com.centromedico.citas_backend.modelo.EstadoCita;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface CitaMedicaRepository extends JpaRepository<CitaMedica, Long> {

  Optional<CitaMedica> findByCodigoCita(String codigoCita);

  List<CitaMedica> findByPacienteIdOrderByFechaHoraInicioDesc(Long pacienteId);

  List<CitaMedica> findByMedicoIdOrderByFechaHoraInicioAsc(Long medicoId);

  List<CitaMedica> findByMedicoIdAndFechaHoraInicioBetweenOrderByFechaHoraInicioAsc(
      Long medicoId, LocalDateTime inicio, LocalDateTime fin);

  List<CitaMedica> findByEstado(EstadoCita estado);

  /**
   * Valida solapamiento de citas para un médico en una franja horaria
   * determinada,
   * excluyendo citas canceladas. Esencial para evitar sobreventa (Double
   * Booking).
   */
  @Query("""
          SELECT COUNT(c) > 0 FROM CitaMedica c
          WHERE c.medico.id = :medicoId
            AND c.estado NOT IN (com.centromedico.citas_backend.modelo.EstadoCita.CANCELADA)
            AND (
              (c.fechaHoraInicio < :fin AND c.fechaHoraFin > :inicio)
            )
      """)
  boolean existsSolapamientoCitaMedico(
      @Param("medicoId") Long medicoId,
      @Param("inicio") LocalDateTime inicio,
      @Param("fin") LocalDateTime fin);

  /**
   * Valida si el paciente ya tiene otra cita activa en la misma franja horaria.
   */
  @Query("""
          SELECT COUNT(c) > 0 FROM CitaMedica c
          WHERE c.paciente.id = :pacienteId
            AND c.estado NOT IN (com.centromedico.citas_backend.modelo.EstadoCita.CANCELADA)
            AND (
              (c.fechaHoraInicio < :fin AND c.fechaHoraFin > :inicio)
            )
      """)
  boolean existsSolapamientoCitaPaciente(
      @Param("pacienteId") Long pacienteId,
      @Param("inicio") LocalDateTime inicio,
      @Param("fin") LocalDateTime fin);

  // Métricas para Dashboard
  long countByEstado(EstadoCita estado);

  long countByFechaHoraInicioBetween(LocalDateTime inicio, LocalDateTime fin);
}
