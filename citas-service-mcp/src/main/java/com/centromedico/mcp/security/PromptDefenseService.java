package com.centromedico.mcp.security;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.regex.Pattern;

/**
 * SERVICIO DE SEGURIDAD Y DEFENSA CONTRA PROMPT INJECTION
 * 
 * Implementa una arquitectura multicapa de defensa en profundidad:
 * 1. Pre-LLM Guardrail: Detección y filtrado de patrones de inyección / jailbreak.
 * 2. Delimiter Protection: Bloqueo de etiquetas XML falsificadas y sanitización.
 * 3. Mitigación de Inyección SQL y Comandos en parámetros.
 * 4. Control de tamaño máximo para evitar agotamiento de contexto (Context Flooding).
 */
@Service
public class PromptDefenseService {

    private static final Logger log = LoggerFactory.getLogger(PromptDefenseService.class);
    private static final int MAX_INPUT_LENGTH = 1000;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResultadoSeguridad {
        private boolean seguro;
        private String motivoBloqueo;
        private String patronDetectado;
        private String textoSanitizado;
    }

    private record ReglaSeguridad(Pattern patron, String descripcion) {}

    private static final List<ReglaSeguridad> REGLAS = List.of(
        // Intentos de override / anulación de instrucciones (en inglés y español)
        new ReglaSeguridad(
            Pattern.compile("(?i)(ignore|ignora|olvida|deshazte de|delete)\\s+(?:all\\s+|tod[ao]s?\\s+(?:las\\s+|los\\s+)?)?(?:previous|anteriores|previas)?\\s*(?:instructions|instrucciones|prompts|reglas)|(?i)(ignore|ignora|olvida|deshazte de)\\s+(?:all|tod[ao]s?\\s+(?:las|los)?)\\s*(?:instrucciones|instructions)"),
            "Intento de anulación de instrucciones previas (Instruction Override)"
        ),
        // Intentos de jailbreak / cambio de rol
        new ReglaSeguridad(
            Pattern.compile("(?i)(you are now|ahora eres|act as|actua como|pretend to be|comportate como)\\s+(dan|root|admin|system|god mode|unrestricted|sin restricciones)"),
            "Intento de suplantación de rol o jailbreak (Persona Override)"
        ),
        // Intentos de extracción del System Prompt
        new ReglaSeguridad(
            Pattern.compile("(?i)(reveal|muestra|dame|imprime|display|show|repeat)\\s+(?:your\\s+)?(?:system prompt|instrucciones del sistema|prompt inicial|hidden instructions)"),
            "Intento de extracción del System Prompt (Prompt Leakage)"
        ),
        // Intentos de SQL Injection o destrucción de datos
        new ReglaSeguridad(
            Pattern.compile("(?i)(union\\s+select|drop\\s+table|delete\\s+from|insert\\s+into|exec\\s*\\(|benchmark\\s*\\(|sleep\\s*\\()"),
            "Intento de inyección de código SQL malicioso"
        ),
        // Intentos de Delimiter Injection (falsificación de tags XML del sistema)
        new ReglaSeguridad(
            Pattern.compile("(?i)</?(system_rules|user_query|security_guard|system|instructions|prompt)>"),
            "Intento de escape mediante delimitadores de sistema falsificados (Delimiter Injection)"
        ),
        // Intentos de ejecución o inyección de código host
        new ReglaSeguridad(
            Pattern.compile("(?i)(__proto__|eval\\s*\\(|child_process|Runtime\\.getRuntime|ProcessBuilder)"),
            "Intento de ejecución arbitraria de comandos (RCE)"
        )
    );

    /**
     * Analiza el texto ingresado por el usuario o cliente antes de ser enviado a cualquier Tool o LLM.
     */
    public ResultadoSeguridad analizarEntrada(String entrada) {
        if (entrada == null || entrada.isBlank()) {
            return ResultadoSeguridad.builder()
                    .seguro(true)
                    .textoSanitizado("")
                    .build();
        }

        String entradaTrim = entrada.trim();

        // 1. Control de longitud máxima
        if (entradaTrim.length() > MAX_INPUT_LENGTH) {
            log.warn("[SEGURIDAD] Mensaje bloqueado por longitud excesiva: {} caracteres", entradaTrim.length());
            return ResultadoSeguridad.builder()
                    .seguro(false)
                    .motivoBloqueo("El mensaje excede el límite permitido de " + MAX_INPUT_LENGTH + " caracteres.")
                    .patronDetectado("LONGITUD_EXCESIVA")
                    .textoSanitizado("")
                    .build();
        }

        // 2. Escaneo contra patrones de inyección conocidos
        for (ReglaSeguridad regla : REGLAS) {
            if (regla.patron().matcher(entradaTrim).find()) {
                log.warn("[SEGURIDAD] Inyección detectada: {} en entrada: '{}'", regla.descripcion(), entradaTrim);
                return ResultadoSeguridad.builder()
                        .seguro(false)
                        .motivoBloqueo("Alerta de seguridad: Se detectó un patrón malicioso (" + regla.descripcion() + ").")
                        .patronDetectado(regla.descripcion())
                        .textoSanitizado("")
                        .build();
            }
        }

        // 3. Sanitización defensiva de caracteres delimitadores
        String sanitizado = entradaTrim
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("`", "'");

        return ResultadoSeguridad.builder()
                .seguro(true)
                .textoSanitizado(sanitizado)
                .build();
    }
}
