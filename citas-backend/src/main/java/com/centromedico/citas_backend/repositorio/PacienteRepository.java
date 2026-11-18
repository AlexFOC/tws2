package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.modelo.Paciente;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PacienteRepository extends JpaRepository<Paciente, Long> {
    Optional<Paciente> findByUsuarioId(Long usuarioId);

    Optional<Paciente> findByDni(String dni);

    boolean existsByDni(String dni);

    Optional<Paciente> findByNumeroHistorialClinico(String numeroHistorialClinico);
}
