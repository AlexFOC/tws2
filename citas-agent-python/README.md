# 🤖 Agente Conversacional & Cliente MCP (Python)

Microservicio del Agente Inteligente desarrollado en **Python (FastAPI + HTTPX)** que actúa como **Cliente MCP**, consumiendo el Servidor MCP en Java (`citas-service-mcp` en puerto 7206) y exponiendo la API conversacional para el frontend React.

---

## 🛡️ Características
1. **Cliente MCP (Model Context Protocol):**
   - Conexión a `http://citas-service-mcp:7206/mcp/sse`.
   - Handshake JSON-RPC y descubrimiento dinámico de herramientas (`tools/list`).
   - Invocación de herramientas (`tools/call` para `buscar_medicos`, `consultar_disponibilidad`, `agendar_cita`, etc.).
   - Fallback directo a la API de Spring Boot para máxima resiliencia.

2. **Defensa Activa contra Prompt Injection:**
   - Pre-LLM Guardrail en Python (`prompt_defense.py`).
   - Bloqueo de *Instruction Override*, *Persona Override (Jailbreak)*, *System Prompt Leakage*, SQL Injection y Delimiter Injection.
   - Sanitización de caracteres peligrosos.

3. **API REST para Frontend:**
   - `POST /api/chat`: Procesa la conversación del paciente o recepcionista.
   - `GET /health`: Healthcheck operativo.
   - `GET /api/tools`: Listado de tools MCP activas.

---

## 🚀 Ejecución

### 1. Ejecución Local (Windows / Linux)
```powershell
pip install -r requirements.txt
python main.py
```
El agente iniciará en `http://localhost:3001`.

### 2. Ejecución con Docker
```bash
docker compose up -d citas-agent-python
```
