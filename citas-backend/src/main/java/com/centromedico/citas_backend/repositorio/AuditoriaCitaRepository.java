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

    @org.springframework.data.jpa.repository.Query("""
        SELECT a FROM AuditoriaCita a
        WHERE (:citaId IS NULL OR a.citaId = :citaId)
          AND (:tipoEvento IS NULL OR a.tipoEvento = :tipoEvento)
          AND (:usuario IS NULL OR LOWER(a.usuarioResponsable) LIKE LOWER(CONCAT('%', :usuario, '%')))
          AND (:inicio IS NULL OR a.fechaHora >= :inicio)
          AND (:fin IS NULL OR a.fechaHora <= :fin)
        ORDER BY a.fechaHora DESC
    """)
    List<AuditoriaCita> buscarConFiltros(
            @org.springframework.data.repository.query.Param("citaId") Long citaId,
            @org.springframework.data.repository.query.Param("tipoEvento") TipoEventoAuditoria tipoEvento,
            @org.springframework.data.repository.query.Param("usuario") String usuario,
            @org.springframework.data.repository.query.Param("inicio") LocalDateTime inicio,
            @org.springframework.data.repository.query.Param("fin") LocalDateTime fin
    );
}
