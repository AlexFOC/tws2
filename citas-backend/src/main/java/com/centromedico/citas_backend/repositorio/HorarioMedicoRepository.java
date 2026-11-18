package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.HorarioMedico;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.DayOfWeek;
import java.util.List;

@Repository
public interface HorarioMedicoRepository extends JpaRepository<HorarioMedico, Long> {
    List<HorarioMedico> findByMedicoIdAndActivoTrue(Long medicoId);

    List<HorarioMedico> findByMedicoIdAndDiaSemanaAndActivoTrue(Long medicoId, DayOfWeek diaSemana);
}
