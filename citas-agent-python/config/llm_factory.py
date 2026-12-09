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
            timeout=httpx.Timeout(connect=3.0, read=10.0, write=5.0, pool=3.0),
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


def get_llm(
    temperature: float = 0.0,
    max_tokens: Optional[int] = None,
    streaming: bool = False,
    model_override: Optional[str] = None
) -> ChatOpenAI:
    """
    Construye y retorna el cliente LLM configurado.
    Prioriza Google Gemini configurado en .env (gemini-3.5-flash-lite),
    con socket keep-alive y protección contra truncamiento por thinking tokens.
    """
    provider = (settings.LLM_PROVIDER or "auto").lower()
    http_client = get_shared_http_client()

    # 1. Google Gemini (Endpoint compatible con OpenAI)
    if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("sk-dummy"):
        if provider in ["gemini", "google", "auto"] or not settings.OPENAI_API_KEY:
            model = model_override or settings.GEMINI_MODEL or "gemini-3.5-flash-lite"
            # En modelos Gemini con thinking, max_tokens pequeños truncan la salida en 1-3 palabras
            safe_max_tokens = max(max_tokens, 700) if max_tokens is not None else 1024
            kwargs = {
                "model": model,
                "temperature": temperature,
                "api_key": settings.GEMINI_API_KEY,
                "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
                "http_async_client": http_client,
                "streaming": streaming,
                "reasoning_effort": "low",
                "max_retries": 0,
                "max_tokens": safe_max_tokens,
            }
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
