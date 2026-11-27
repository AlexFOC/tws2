import logging
from typing import Optional
import httpx
from langchain_openai import ChatOpenAI
from config.settings import settings

logger = logging.getLogger(__name__)

# Pool de conexiones HTTP reutilizable con keep-alive persistente para eliminar TLS handshakes repetidos
_async_http_client: Optional[httpx.AsyncClient] = None


def get_shared_http_client() -> httpx.AsyncClient:
    """Retorna un cliente HTTP asíncrono singleton optimizado con límites de pooling y keep-alive."""
    global _async_http_client
    if _async_http_client is None or _async_http_client.is_closed:
        _async_http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(connect=5.0, read=25.0, write=5.0, pool=5.0),
            limits=httpx.Limits(max_keepalive_connections=30, max_connections=60, keepalive_expiry=120.0)
        )
    return _async_http_client


def is_llm_available() -> bool:
    """
    Retorna True si hay al menos un proveedor de IA configurado con una API Key válida.
    Soporta Google Gemini y OpenAI.
    """
    if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("sk-dummy") and len(settings.GEMINI_API_KEY) > 10:
        return True
    if settings.OPENAI_API_KEY and not settings.OPENAI_API_KEY.startswith("sk-dummy") and len(settings.OPENAI_API_KEY) > 10:
        return True
    return False


def get_llm(temperature: float = 0.0, max_tokens: Optional[int] = None, streaming: bool = False) -> ChatOpenAI:
    """
    Construye y retorna el cliente LLM configurado.
    Prioriza Google Gemini configurado en .env (utilizando el endpoint oficial
    compatible con OpenAI de Google para mantener compatibilidad total con LangChain y Function Calling),
    con socket keep-alive mediante httpx.AsyncClient compartido.
    """
    provider = (settings.LLM_PROVIDER or "auto").lower()
    http_client = get_shared_http_client()

    # 1. Google Gemini (Endpoint compatible con OpenAI)
    if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("sk-dummy"):
        if provider in ["gemini", "google", "auto"] or not settings.OPENAI_API_KEY:
            model = settings.GEMINI_MODEL or "gemini-3.5-flash-lite"
            kwargs = {
                "model": model,
                "temperature": temperature,
                "api_key": settings.GEMINI_API_KEY,
                "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
                "http_async_client": http_client,
                "streaming": streaming
            }
            if max_tokens:
                kwargs["max_tokens"] = max_tokens
            return ChatOpenAI(**kwargs)

    # 2. OpenAI Oficial
    if settings.OPENAI_API_KEY and not settings.OPENAI_API_KEY.startswith("sk-dummy"):
        model = settings.MODEL_NAME or "gpt-4o-mini"
        kwargs = {
            "model": model,
            "temperature": temperature,
            "api_key": settings.OPENAI_API_KEY,
            "http_async_client": http_client,
            "streaming": streaming
        }
        if max_tokens:
            kwargs["max_tokens"] = max_tokens
        return ChatOpenAI(**kwargs)

    # 3. Fallback Dummy cuando no hay API Key configurada
    logger.warning("⚠️ [LLM Factory] No se detectó ninguna API Key válida. Operando en modo heurístico / reglas.")
    return ChatOpenAI(
        model=settings.MODEL_NAME or "gpt-4o-mini",
        temperature=temperature,
        api_key="sk-dummy",
        streaming=streaming
    )
