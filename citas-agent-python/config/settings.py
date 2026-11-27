import os
from pathlib import Path
from dotenv import load_dotenv

# Cargar variables de entorno del archivo .env local y del .env universal en raíz
root_env = Path(__file__).resolve().parent.parent.parent / ".env"
local_env = Path(__file__).resolve().parent.parent / ".env"

if root_env.exists():
    load_dotenv(dotenv_path=root_env, override=False)
if local_env.exists():
    load_dotenv(dotenv_path=local_env, override=False)


class Settings:
    # ── LLM Y PROMPT BASE ────────────────────────────────────────────────────
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    MODEL_NAME: str = os.getenv("MODEL_NAME", "gpt-4o-mini")
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "auto")
    CLIENT_NAME: str = os.getenv("CLIENT_NAME", "Centro Médico")

    @property
    def CLIENT_NAME_TITLE(self) -> str:
        return self.CLIENT_NAME.title() if self.CLIENT_NAME else "Centro Médico"

    # ── SERVIDOR MCP (Model Context Protocol) ────────────────────────────────
    # Endpoint SSE del servidor MCP oficial Spring AI (puerto 7206)
    MCP_SERVER_URL: str = os.getenv("MCP_SERVER_URL", "http://localhost:7206/mcp/sse")

    # ── BACKEND MÉDICO (Spring Boot) ─────────────────────────────────────────
    BACKEND_URL: str = os.getenv("BACKEND_URL", "http://localhost:8080/api/v1")

    # ── PERSISTENCIA REDIS ───────────────────────────────────────────────────
    # Si Redis no responde, el agente conmuta automáticamente a memoria volátil.
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://citas-redis:6379/0")

    # ── SERVIDOR WEB ─────────────────────────────────────────────────────────
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "3001"))


settings = Settings()
