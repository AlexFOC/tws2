package com.centromedico.mcp.controller;

import com.centromedico.mcp.dto.ChatMessageRequestDTO;
import com.centromedico.mcp.dto.ChatMessageResponseDTO;
import com.centromedico.mcp.service.AgentOrchestratorService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Mono;

/**
 * CONTROLADOR REST CONVERSACIONAL
 * 
 * Expone la API consumida por la interfaz de Chat del Frontend React,
 * conectándola directamente al ecosistema de herramientas MCP con defensas activas.
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final AgentOrchestratorService orchestratorService;

    public ChatController(AgentOrchestratorService orchestratorService) {
        this.orchestratorService = orchestratorService;
    }

    @PostMapping
    public Mono<ResponseEntity<ChatMessageResponseDTO>> enviarMensaje(@RequestBody ChatMessageRequestDTO request) {
        return Mono.fromCallable(() -> orchestratorService.procesarMensaje(request))
                .map(ResponseEntity::ok)
                .onErrorResume(e -> Mono.just(ResponseEntity.internalServerError().body(
                        ChatMessageResponseDTO.builder()
                                .respuesta("Error interno en el servicio de agente MCP: " + e.getMessage())
                                .build()
                )));
    }
}
