import asyncio
import json
import logging
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware

from config.settings import settings
from agent.agent import get_agent
from agent.dto import ChatRequest, ChatResponse
from service.chat_service import process_chat_message, stream_chat_message
from client.mcp_client import mcp_client
from security.prompt_defense import PromptDefenseService
from cache.redis_cache_manager import redis_cache_manager
from observability.latency_profiler import LatencyProfiler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s"
)
logger = logging.getLogger("api_server")

VERSION = "3.2.0-sub-second-performance"


async def _background_warmup():
    """Inicializa Redis, LangGraph y MCP en segundo plano sin bloquear el puerto HTTP."""
    try:
        await redis_cache_manager.warmup()
        await get_agent()
        await mcp_client.ensure_connection()
        logger.info("⚡ Warmup de alta velocidad completado. Pipeline listo para respuesta sub-1-segundo.")
    except asyncio.CancelledError:
        pass
    except Exception as e:
        logger.warning(f"Aviso durante inicio del agente: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Ciclo de vida optimizado:
    Abre el puerto HTTP inmediatamente para superar healthchecks cloud (< 1s)
    y ejecuta el pre-calentamiento de Redis, LangGraph y MCP en segundo plano.
    """
    logger.info(f"🚀 Iniciando Agente V3 ({settings.CLIENT_NAME}) versión {VERSION}...")
    warmup_task = asyncio.create_task(_background_warmup())
    try:
        yield
    finally:
        if not warmup_task.done():
            warmup_task.cancel()
        logger.info("🛑 Deteniendo Agente V3...")


app = FastAPI(
    title=f"Agente Clínico V3 - {settings.CLIENT_NAME}",
    description="Agente Conversacional Médico de Baja Latencia (Sub-1-Segundo) con LangGraph, MCP y Redis Stack RediSearch",
    version=VERSION,
    lifespan=lifespan
)

# Configuración de CORS
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Total-Latency-Ms", "X-Cache-Status", "X-Execution-Lane", "X-Latency-Breakdown"]
)


@app.get("/")
@app.get("/health")
async def health_check():
    """Endpoint de monitoreo y verificación de salud."""
    mcp_active = mcp_client.session is not None
    active_model = settings.GEMINI_MODEL if settings.GEMINI_API_KEY else settings.MODEL_NAME
    return {
        "status": "UP",
        "service": "citas-agent-v3-python",
        "version": VERSION,
        "client_name": settings.CLIENT_NAME,
        "model": active_model,
        "mcp_connected": mcp_active,
        "mcp_server_url": settings.MCP_SERVER_URL,
        "cache_system": "Redis Stack (RediSearch + HNSW Float32 Vector + ONNX FastEmbed)"
    }


@app.get("/api/tools")
async def list_tools():
    """Lista las herramientas descubiertas en el Servidor MCP."""
    tools = await mcp_client.list_tools()
    tool_names = [getattr(t, "name", str(t)) for t in tools]
    return {
        "count": len(tools),
        "tools": tool_names
    }


@app.get("/api/supervision")
async def supervision_endpoint():
    """
    Panel de supervisión del Agente y Servidor MCP para el Administrador.
    Retorna estado de conexión MCP, herramientas descubiertas, telemetría de latencia P50/P95,
    guardrails activos e incidentes de Prompt Injection bloqueados.
    """
    tools_info = []
    try:
        tools_raw = await mcp_client.list_tools()
        for t in tools_raw:
            tools_info.append({
                "name": getattr(t, "name", str(t)),
                "description": getattr(t, "description", "Herramienta clínica del centro médico"),
                "parameters": getattr(t, "inputSchema", {})
            })
    except Exception as e:
        logger.error(f"Error listando tools para supervisión: {e}")

    mcp_active = mcp_client.session is not None
    incidents = PromptDefenseService.get_audit_logs()

    active_model = settings.GEMINI_MODEL if settings.GEMINI_API_KEY else settings.MODEL_NAME
    provider_name = f"Google Gemini ({active_model})" if settings.GEMINI_API_KEY else f"OpenAI ({active_model})"

    return {
        "status": "UP",
        "mcp_server": {
            "connected": mcp_active,
            "url": settings.MCP_SERVER_URL,
            "transport": "Server-Sent Events (SSE) / JSON-RPC 2.0",
            "protocol_version": "2024-11-05 / 2025-11-25",
            "tools_count": len(tools_info),
            "tools": tools_info
        },
        "agent": {
            "name": settings.CLIENT_NAME,
            "version": VERSION,
            "framework": "LangGraph V3 (StateGraph)",
            "model": active_model,
            "provider": provider_name
        },
        "latency_telemetry": LatencyProfiler.get_supervision_metrics(),
        "security": {
            "guardrail_status": "ACTIVO",
            "max_input_length": PromptDefenseService.MAX_INPUT_LENGTH,
            "blocked_incidents_count": len(incidents),
            "rules_active": [
                "Instruction Override Protection",
                "Persona Override & Jailbreak Defense",
                "System Prompt Leakage Prevention",
                "SQL Injection Filter",
                "Delimiter & Tag Sanitization",
                "Context Window Flood Limiter"
            ]
        }
    }


@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    """
    Endpoint principal síncrono para interacción conversacional (compatibilidad hacia atrás).
    Inyecta headers HTTP de telemetría de latencia:
    - X-Total-Latency-Ms
    - X-Cache-Status (HIT_EXACT, HIT_SEMANTIC, MISS, BYPASS_MUTATION)
    - X-Execution-Lane (LANE_1_FAST_PATH, LANE_2_PREFETCH, LANE_3_AGENTIC)
    - X-Latency-Breakdown
    """
    from fastapi.responses import JSONResponse
    profiler = LatencyProfiler()
    try:
        chat_resp = await process_chat_message(request, profiler=profiler)
        headers = {
            "X-Total-Latency-Ms": str(round(profiler.total_ms, 2)),
            "X-Cache-Status": str(profiler.cache_status),
            "X-Execution-Lane": str(profiler.lane_used),
            "X-Latency-Breakdown": json.dumps(profiler.to_dict())
        }
        return JSONResponse(content=chat_resp.model_dump(), headers=headers)
    except Exception as e:
        logger.error(f"Error procesando conversación para {request.id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error interno procesando mensaje: {str(e)}")


@app.post("/api/chat/stream")
async def stream_chat_endpoint(request: ChatRequest):
    """
    Nuevo endpoint de streaming Server-Sent Events (SSE) sub-segundo:
    Emite eventos progresivos (status, token, meta, done) para reducir el TTFT < 800ms
    y permitir renderizado reactivo inmediato en el Frontend.
    """
    return StreamingResponse(
        stream_chat_message(request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


@app.post("/api/v3/{bot_id}", response_model=ChatResponse)
async def chat_v3_compat_endpoint(bot_id: str, request: ChatRequest, response: Response):
    """
    Endpoint de compatibilidad con plataformas de mensajería (WhatsApp/Web/LHIA).
    """
    logger.info(f"Petición recibida en ruta LHIA v3 para bot_id={bot_id}")
    return await chat_endpoint(request, response)


if __name__ == "__main__":
    uvicorn.run(
        "api_server:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False
    )
