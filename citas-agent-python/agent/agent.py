import asyncio
import logging
from config.settings import settings
from .graph import workflow

logger = logging.getLogger(__name__)

_agent_instance = None
_agent_lock = None


def _get_memory_checkpointer():
    """
    Checkpointer en memoria volátil de respaldo.
    Permite que el agente mantenga memoria conversacional sin requerir Redis en local.
    """
    try:
        from langgraph.checkpoint.memory import MemorySaver
        return MemorySaver()
    except ImportError:
        from langgraph.checkpoint.memory import InMemorySaver
        return InMemorySaver()


async def get_agent():
    """
    Inicializa y compila el StateGraph del agente con persistencia.
    Utiliza Redis si está disponible; si no, hace fallback transparente a memoria.
    """
    global _agent_instance, _agent_lock
    if _agent_instance is not None:
        return _agent_instance

    if _agent_lock is None:
        _agent_lock = asyncio.Lock()

    async with _agent_lock:
        if _agent_instance is None:
            try:
                from langgraph.checkpoint.redis import AsyncRedisSaver
                logger.info(f"🔌 Conectando persistencia conversacional a Redis: {settings.REDIS_URL}...")
                checkpointer = AsyncRedisSaver(settings.REDIS_URL)
                await checkpointer.setup()
                _agent_instance = workflow.compile(checkpointer=checkpointer)
                logger.info("✅ Agente compilado con persistencia Redis activa.")
            except Exception as e:
                logger.warning(
                    f"⚠️ Redis no disponible ({e}). Compilando agente con checkpointer EN MEMORIA (ideal para desarrollo)."
                )
                _agent_instance = workflow.compile(checkpointer=_get_memory_checkpointer())

    return _agent_instance
