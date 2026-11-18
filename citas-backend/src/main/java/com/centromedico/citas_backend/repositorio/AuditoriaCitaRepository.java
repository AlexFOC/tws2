package com.centromedico.citas_backend.repositorio;

import com.centromedico.citas_backend.auditoria.AuditoriaCita;
import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AuditoriaCitaRepository extends JpaRepository<AuditoriaCita, Long> {

    List<AuditoriaCita> findByCitaIdOrderByFechaHoraDesc(Long citaId);

    List<AuditoriaCita> findByUsuarioResponsableOrderByFechaHoraDesc(String usuarioResponsable);

    List<AuditoriaCita> findByTipoEvento(TipoEventoAuditoria tipoEvento);

    List<AuditoriaCita> findByFechaHoraBetweenOrderByFechaHoraDesc(LocalDateTime inicio, LocalDateTime fin);
}
