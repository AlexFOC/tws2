import logging
import sys
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from config.settings import settings
from agent.agent import get_agent
from agent.dto import ChatRequest, ChatResponse
from service.chat_service import process_chat_message
from client.mcp_client import mcp_client

# Configuración básica de logs en consola
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s"
)
logger = logging.getLogger("api_server")

VERSION = "1.0.0-template-v3"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Ciclo de vida de la aplicación: inicialización y apagado."""
    logger.info(f"🚀 Iniciando Agente V3 ({settings.CLIENT_NAME}) versión {VERSION}...")
    try:
        # Precargar el agente y el checkpointer
        await get_agent()
        # Intentar conectar con el servidor MCP en segundo plano
        await mcp_client.ensure_connection()
    except Exception as e:
        logger.warning(f"Aviso durante inicio del agente: {e}")
    yield
    logger.info("🛑 Deteniendo Agente V3...")


app = FastAPI(
    title=f"Agente V3 - {settings.CLIENT_NAME}",
    description="Plantilla estándar de Agente Conversacional basado en LangGraph y protocolo MCP",
    version=VERSION,
    lifespan=lifespan
)

# Configuración de CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    """Endpoint de monitoreo y verificación de salud."""
    mcp_active = mcp_client.session is not None
    return {
        "status": "UP",
        "service": "agente-v3-template",
        "version": VERSION,
        "client_name": settings.CLIENT_NAME,
        "model": settings.MODEL_NAME,
        "mcp_connected": mcp_active,
        "mcp_server_url": settings.MCP_SERVER_URL
    }


@app.post("/api/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    """
    Endpoint principal para interacción conversacional.
    Recibe texto, identificador de usuario y contexto, retornando la respuesta del agente.
    """
    try:
        response = await process_chat_message(request)
        return response
    except Exception as e:
        logger.error(f"Error procesando conversación para {request.id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error interno procesando mensaje: {str(e)}")


@app.post("/api/v3/{bot_id}", response_model=ChatResponse)
async def chat_v3_compat_endpoint(bot_id: str, request: ChatRequest):
    """
    Endpoint de compatibilidad con la plataforma LHIA y gateways de mensajería (WhatsApp/Web).
    """
    logger.info(f"Petición recibida en ruta LHIA v3 para bot_id={bot_id}")
    return await chat_endpoint(request)


if __name__ == "__main__":
    uvicorn.run(
        "api_server:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False
    )
