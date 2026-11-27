import os
from pathlib import Path
from dotenv import load_dotenv

# Cargar variables de entorno del archivo .env
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path, override=False)


class Settings:
    # ── LLM Y PROMPT BASE ────────────────────────────────────────────────────
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    MODEL_NAME: str = os.getenv("MODEL_NAME", "gpt-4o-mini")
    CLIENT_NAME: str = os.getenv("CLIENT_NAME", "Asistente Virtual")

    @property
    def CLIENT_NAME_TITLE(self) -> str:
        return self.CLIENT_NAME.title() if self.CLIENT_NAME else "Asistente Virtual"

    # ── SERVIDOR MCP (Model Context Protocol) ────────────────────────────────
    # Endpoint SSE del servidor MCP (por ejemplo http://localhost:7206/mcp/sse)
    MCP_SERVER_URL: str = os.getenv("MCP_SERVER_URL", "http://localhost:7206/mcp/sse")

    # ── PERSISTENCIA REDIS ───────────────────────────────────────────────────
    # Si Redis no responde, el agente conmuta automáticamente a memoria volátil.
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # ── SERVIDOR WEB ─────────────────────────────────────────────────────────
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8014"))


settings = Settings()
