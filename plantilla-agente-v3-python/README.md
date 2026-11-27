# 🤖 Plantilla Base: Agente V3 en Python (LangGraph + MCP)

Esta carpeta contiene la **plantilla limpia, desacoplada y modular** del **Agente V3** en Python, basada en la arquitectura utilizada en los módulos de LHIA.

Está libre de reglas de negocio específicas de clientes, carteras bancarias o esquemas rígidos de bases de datos. Sirve como **esqueleto base (boilerplate)** para construir agentes conversacionales multicanal con **LangGraph**, persistencia de estado y consumo nativo de servidores **MCP (Model Context Protocol)**.

---

## 🏛️ Arquitectura del Agente

El agente está construido sobre tres componentes principales:

1. **FastAPI Web Server:** Expone endpoints REST (`/api/chat` y `/api/v3/{bot_id}`) para recibir mensajes desde plataformas de mensajería (WhatsApp, Webchat, App).
2. **LangGraph StateGraph:** Orquesta el ciclo de vida del turno conversacional mediante un grafo de estados:
   - **Clasificador Semántico:** Determina la intención del usuario con un LLM o resuelve clics deterministas de botones interactivos (`button_id`).
   - **Router Condicional:** Enruta el flujo dinámicamente al Skill especializado.
   - **Skills Modulares:** Nodos independientes (`saludo`, `consulta_mcp`, `asesor`, `fuera_ambito`).
   - **Response Node:** Consolida la respuesta final en el historial de mensajes.
3. **Persistencia Dual (Redis + Memoria):** Guarda el historial por `thread_id` en **Redis** (`AsyncRedisSaver`). Si Redis no está en ejecución, conmuta **automáticamente a memoria en proceso** (`MemorySaver`), permitiendo desarrollar y probar localmente de inmediato sin dependencias de infraestructura.
4. **Cliente MCP Nativo:** Se conecta vía SSE a un Servidor MCP (como [`plantilla-service-mcp`](file:///home/t-vibes/Escritorio/TWS2/AgenteLhiaEstandar/plantilla-service-mcp)), descubre herramientas en tiempo real y permite al modelo ejecutarlas.

---

## 📁 Estructura del Proyecto

```text
plantilla-agente-v3-python/
├── api_server.py                 # Servidor FastAPI (endpoints /api/chat y /health)
├── requirements.txt              # Dependencias de Python (LangGraph, FastAPI, MCP, etc.)
├── Dockerfile                    # Contenedor Docker listo para producción
├── run.sh                        # Script de inicio rápido
├── .env.example                  # Variables de entorno documentadas
├── .gitignore                    # Exclusiones git
├── README.md                     # Guía de uso y extensión
├── config/
│   ├── __init__.py
│   └── settings.py               # Configuración centralizada de entorno
├── client/
│   ├── __init__.py
│   └── mcp_client.py             # Cliente MCP SSE con descubrimiento y fallback
├── agent/
│   ├── __init__.py
│   ├── agent.py                  # Compilación del StateGraph con Checkpointer
│   ├── state.py                  # Definición de AgentState y helpers
│   ├── graph.py                  # Definición del flujo StateGraph, clasificador y router
│   ├── dto/
│   │   ├── __init__.py
│   │   └── chat_dto.py           # Modelos Pydantic (ChatRequest, ChatResponse)
│   └── skills/
│       ├── __init__.py
│       ├── saludo_skill.py       # Bienvenida cálida y pregunta abierta
│       ├── consulta_mcp_skill.py # Invocación dinámica de herramientas MCP
│       ├── asesor_skill.py       # Escalado y transferencia a operador humano
│       └── fuera_ambito_skill.py # Manejo cortés de preguntas fuera de dominio
└── service/
    ├── __init__.py
    └── chat_service.py           # Orquestación de peticiones e hilos de chat
```

---

## 🧭 Diagrama de Flujo del Grafo

```mermaid
flowchart LR
    A[Mensaje entrante] --> B[clasificador]
    B -->|SALUDO| C[saludo_skill]
    B -->|CONSULTA_MCP| D[consulta_mcp_skill]
    B -->|ASESOR| E[asesor_skill]
    B -->|FUERA_DE_AMBITO| F[fuera_ambito_skill]
    C --> G[response_node]
    D --> G
    E --> G
    F --> G
    G --> H([Fin de Turno / Respuesta])
```

---

## 🛠️ ¿Cómo agregar un nuevo Skill?

### Paso 1: Crear el nodo del Skill en `agent/skills/`
Crea un archivo nuevo, por ejemplo `agent/skills/mi_nuevo_skill.py`:

```python
from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage
from config.settings import settings
from ..state import AgentState

llm = ChatOpenAI(model=settings.MODEL_NAME, temperature=0)

async def mi_nuevo_skill_node(state: AgentState):
    system_prompt = f"Eres el especialista de {settings.CLIENT_NAME_TITLE} en..."
    messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))
    
    response = await llm.ainvoke(messages)
    return {
        "skill_response": response.content,
        "redirect_to_asesor": False
    }
```

### Paso 2: Registrar la intención y el nodo en `agent/graph.py`

1. Añade la nueva intención al diccionario `INTENCIONES`:
   ```python
   INTENCIONES["NUEVO_TRAMITE"] = "Consultas sobre trámites de registro y certificados."
   ```
2. Añade la ruta en la función `router`:
   ```python
   rutas["NUEVO_TRAMITE"] = "mi_nuevo_skill"
   ```
3. Registra el nodo y sus conexiones en el `workflow`:
   ```python
   workflow.add_node("mi_nuevo_skill", mi_nuevo_skill_node)
   workflow.add_edge("mi_nuevo_skill", "response_node")
   ```

---

## 🚀 Instalación y Puesta en Marcha

### 1. Requisitos previos
- **Python 3.10 o superior**
- Una **OpenAI API Key** (o proveedor compatible de LangChain)
- *(Opcional)* Redis corriendo en `localhost:6379`
- *(Opcional)* El servidor MCP corriendo en `http://localhost:7206/mcp/sse`

### 2. Configurar el entorno local

```bash
# Entrar a la carpeta
cd plantilla-agente-v3-python

# Crear y activar entorno virtual
python3 -m venv venv
source venv/bin/activate

# Instalar dependencias
pip install -r requirements.txt

# Configurar variables de entorno
cp .env.example .env
# Edita .env y coloca tu OPENAI_API_KEY
```

### 3. Ejecutar el servidor

```bash
./run.sh
# O directamente:
python api_server.py
```

El servidor estará escuchando en `http://localhost:8014`.

### 4. Probar con `curl`

#### Mensaje de saludo:
```bash
curl -X POST http://localhost:8014/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "id": "593999999999",
    "user_name": "Carlos",
    "message": "Hola, buenos días"
  }'
```

#### Consulta de herramienta MCP (ej. cálculo de descuento):
```bash
curl -X POST http://localhost:8014/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "id": "593999999999",
    "message": "Quiero calcular un descuento de una compra de 100 dólares para un cliente VIP"
  }'
```

#### Petición de asesor humano:
```bash
curl -X POST http://localhost:8014/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "id": "593999999999",
    "message": "Deseo hablar con un asesor humano por favor"
  }'
```

#### Verificar estado del servicio:
```bash
curl http://localhost:8014/health
```

---

## 🐳 Ejecución con Docker

```bash
# Construir imagen
docker build -t plantilla-agente-v3 .

# Ejecutar contenedor
docker run -p 8014:8014 --env-file .env plantilla-agente-v3
```
