package com.centromedico.citas_backend.servicio;

import com.centromedico.citas_backend.auditoria.AuditoriaCita;
import com.centromedico.citas_backend.auditoria.TipoEventoAuditoria;
import com.centromedico.citas_backend.dto.AuditoriaDTOs.AuditoriaCitaResponse;
import com.centromedico.citas_backend.repositorio.AuditoriaCitaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditoriaService {

    private final AuditoriaCitaRepository auditoriaCitaRepository;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void registrarEvento(
            Long citaId,
            TipoEventoAuditoria tipoEvento,
            String usuarioResponsable,
            String rolUsuario,
            String ipOrigen,
            String estadoAnterior,
            String estadoNuevo,
            String motivoCambio,
            String detalles) {

        String estadoAntSeguro = estadoAnterior != null && estadoAnterior.length() > 100 ? estadoAnterior.substring(0, 100) : estadoAnterior;
        String estadoNuevoSeguro = estadoNuevo != null && estadoNuevo.length() > 100 ? estadoNuevo.substring(0, 100) : estadoNuevo;
        String motivoSeguro = motivoCambio != null && motivoCambio.length() > 500 ? motivoCambio.substring(0, 500) : motivoCambio;

        AuditoriaCita auditoria = AuditoriaCita.builder()
                .citaId(citaId)
                .tipoEvento(tipoEvento)
                .usuarioResponsable(usuarioResponsable != null ? usuarioResponsable : "SISTEMA")
                .rolUsuario(rolUsuario != null ? rolUsuario : "ANONIMO")
                .ipOrigen(ipOrigen != null ? ipOrigen : "127.0.0.1")
                .fechaHora(LocalDateTime.now())
                .estadoAnterior(estadoAntSeguro)
                .estadoNuevo(estadoNuevoSeguro)
                .motivoCambio(motivoSeguro)
                .detalles(detalles)
                .build();

        auditoriaCitaRepository.save(auditoria);
        log.info("Evento de auditoría registrado: [{}] sobre Cita ID {} por {}", tipoEvento, citaId,
                usuarioResponsable);
    }

    @Transactional(readOnly = true)
    public List<AuditoriaCitaResponse> obtenerHistorialPorCita(Long citaId) {
        return auditoriaCitaRepository.findByCitaIdOrderByFechaHoraDesc(citaId)
                .stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AuditoriaCitaResponse> obtenerHistorialPorRangoFechas(LocalDateTime inicio, LocalDateTime fin) {
        return auditoriaCitaRepository.findByFechaHoraBetweenOrderByFechaHoraDesc(inicio, fin)
                .stream()
                .map(this::mapearAResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AuditoriaCitaResponse> buscarConFiltros(Long citaId, com.centromedico.citas_backend.auditoria.TipoEventoAuditoria tipoEvento, String usuario, LocalDateTime inicio, LocalDateTime fin) {
        return auditoriaCitaRepository.buscarConFiltros(citaId, tipoEvento, usuario, inicio, fin)
                .stream()
                .map(this::mapearAResponse)
                .toList();
    }

    private AuditoriaCitaResponse mapearAResponse(AuditoriaCita a) {
        return AuditoriaCitaResponse.builder()
                .id(a.getId())
                .citaId(a.getCitaId())
                .tipoEvento(a.getTipoEvento())
                .usuarioResponsable(a.getUsuarioResponsable())
                .rolUsuario(a.getRolUsuario())
                .ipOrigen(a.getIpOrigen())
                .fechaHora(a.getFechaHora())
                .estadoAnterior(a.getEstadoAnterior())
                .estadoNuevo(a.getEstadoNuevo())
                .motivoCambio(a.getMotivoCambio())
                .detalles(a.getDetalles())
                .build();
    }
}
