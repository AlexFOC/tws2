package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.Especialidad;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface EspecialidadRepository extends JpaRepository<Especialidad, Long> {
    Optional<Especialidad> findByNombre(String nombre);

    boolean existsByNombre(String nombre);

    List<Especialidad> findByActivaTrue();
}
