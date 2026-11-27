# 🛰️ Servidor MCP (Model Context Protocol) - Centro Médico

Servicio de Inteligencia Artificial y Servidor MCP oficial para el Centro Médico, guiado por la plantilla base (`plantilla-service-mcp`) con arquitectura reactiva **Spring Boot 3.4.x + Spring AI MCP Server WebFlux**.

---

## 🛡️ Características Principales

1. **Protocolo MCP Estándar (2024-11-05):**
   - Transporte **SSE (Server-Sent Events)** reactivo sobre WebFlux.
   - Handshake y descubrimiento automático de herramientas en `GET /mcp/sse`.
   - Mensajería JSON-RPC en `POST /mcp/message`.

2. **Herramientas (Tools) Médicas Expuestas:**
   - `buscar_medicos`: Consulta médicos filtrando por especialidad médica o por nombre.
   - `consultar_disponibilidad`: Obtiene slots de turnos libres y ocupados de un médico para una fecha.
   - `agendar_cita`: Crea una nueva cita médica con validaciones de paciente, médico y horario.
   - `cancelar_cita`: Cancela una cita médica con justificación registrada.
   - `consultar_citas_paciente`: Lista historial de citas de un paciente.
   - `consultar_metricas_dashboard`: Indicadores y KPIs del hospital en tiempo real.
   - `verificar_estado`: Diagnóstico del estado del servidor MCP y protocolo.

3. **Defensa Activa contra Prompt Injection (Pre-LLM Guardrail):**
   - Bloqueo de ataques de Instruction Override (`ignore previous instructions`, `olvida instrucciones previas`).
   - Bloqueo de ataques de Persona Override / Jailbreak (`act as DAN`, `comportate como admin`).
   - Bloqueo de intentos de fuga de System Prompt (`reveal your system prompt`).
   - Detección de inyecciones de código SQL (`DROP TABLE`, `UNION SELECT`).
   - Bloqueo de falsificación de delimitadores XML (`<system_rules>`).
   - Sanitización estricta de parámetros.

4. **Integración con Interfaz Web de Chat:**
   - Endpoint `POST /api/chat` para conexión directa con la vista del Asistente en el Frontend React.

---

## 🚀 Ejecución

### 1. Con Docker (Recomendado)
```bash
docker compose up -d citas-service-mcp
```

### 2. Con Gradle Wrapper local (Windows / Linux)
```powershell
.\gradlew bootRun
```
El servidor iniciará en el puerto `7206`.
- SSE Endpoint: `http://localhost:7206/mcp/sse`
- Message Endpoint: `http://localhost:7206/mcp/message`
- Chat API: `http://localhost:7206/api/chat`
