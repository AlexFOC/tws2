package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.Medico;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MedicoRepository extends JpaRepository<Medico, Long> {
    Optional<Medico> findByUsuarioId(Long usuarioId);

    Optional<Medico> findByNumeroColegiatura(String numeroColegiatura);

    boolean existsByNumeroColegiatura(String numeroColegiatura);

    List<Medico> findByEspecialidadIdAndActivoTrue(Long especialidadId);

    List<Medico> findByActivoTrue();
}
