import asyncio
import json
import logging
from contextlib import AsyncExitStack
from typing import Any, Dict, List, Optional

from mcp import ClientSession
from mcp.client.sse import sse_client
from config.settings import settings

logger = logging.getLogger(__name__)


class MCPClient:
    """
    Cliente para consumir un servidor MCP mediante transporte SSE (Server-Sent Events).
    Permite:
    1. Descubrir herramientas disponibles dinámicamente.
    2. Convertir esquemas MCP a formato invocable por OpenAI / LangChain.
    3. Ejecutar herramientas en el servidor MCP remoto de forma asíncrona.
    """

    def __init__(self):
        self.session: Optional[ClientSession] = None
        self.exit_stack: Optional[AsyncExitStack] = None
        self._lock = asyncio.Lock()

    async def _connect(self):
        """Establece la conexión SSE con el servidor MCP."""
        url = settings.MCP_SERVER_URL
        if not url:
            logger.info("URL de MCP no configurada. El agente funcionará en modo autónomo.")
            return

        self.exit_stack = AsyncExitStack()
        try:
            logger.info(f"Conectando al servidor MCP en: {url}")
            streams = await self.exit_stack.enter_async_context(sse_client(url))
            read, write = streams

            self.session = await self.exit_stack.enter_async_context(ClientSession(read, write))
            await self.session.initialize()
            logger.info("✅ Sesión MCP inicializada correctamente.")

            # Listar herramientas activas
            tools_response = await self.session.list_tools()
            tools_names = [t.name for t in tools_response.tools] if hasattr(tools_response, "tools") else []
            logger.info(f"🛠️ Herramientas MCP detectadas ({len(tools_names)}): {', '.join(tools_names)}")
        except Exception as e:
            logger.warning(f"⚠️ No se pudo conectar al servidor MCP ({e}). El agente continuará sin herramientas externas.")
            if self.exit_stack:
                try:
                    await self.exit_stack.aclose()
                except Exception:
                    pass
                self.exit_stack = None
            self.session = None

    async def ensure_connection(self):
        """Asegura que haya una sesión activa antes de realizar peticiones."""
        if self.session is None:
            async with self._lock:
                if self.session is None:
                    await self._connect()

    async def list_tools(self) -> List[Any]:
        """Devuelve la lista de herramientas registradas en el servidor MCP."""
        await self.ensure_connection()
        if not self.session:
            return []
        try:
            resp = await self.session.list_tools()
            return resp.tools if hasattr(resp, "tools") else []
        except Exception as e:
            logger.error(f"Error listando herramientas MCP: {e}")
            return []

    async def get_tool_schema(self, tool_name: str) -> Optional[Dict[str, Any]]:
        """
        Obtiene el esquema de una herramienta y lo adapta a la estructura
        esperada por LangChain / OpenAI (name, description, parameters).
        """
        await self.ensure_connection()
        if not self.session:
            return None

        try:
            tools = await self.list_tools()
            for tool in tools:
                if tool.name == tool_name:
                    schema = (
                        getattr(tool, "inputSchema", None)
                        or getattr(tool, "input_schema", None)
                        or getattr(tool, "parameters", None)
                    )
                    if schema is None and hasattr(tool, "model_dump"):
                        volcado = tool.model_dump()
                        schema = volcado.get("inputSchema") or volcado.get("input_schema")

                    return {
                        "name": tool.name,
                        "description": tool.description or "",
                        "parameters": schema or {"type": "object", "properties": {}},
                    }
        except Exception as e:
            logger.error(f"Error obteniendo esquema para '{tool_name}': {e}")

        return None

    async def invoke_tool(self, tool_name: str, args: Dict[str, Any]) -> str:
        """
        Ejecuta una herramienta en el servidor MCP y retorna el resultado en texto/JSON.
        """
        await self.ensure_connection()
        if not self.session:
            return f"[Aviso: Servidor MCP no disponible para ejecutar '{tool_name}']"

        try:
            logger.info(f"🔌 MCP TOOL REQUEST: {tool_name} -> {args}")
            response = await self.session.call_tool(tool_name, arguments=args)

            # Extraer contenido de la respuesta MCP
            text_response = ""
            if hasattr(response, "content") and isinstance(response.content, list):
                text_response = response.content[0].text if response.content else ""
            else:
                text_response = str(response)

            logger.info(f"🔌 MCP TOOL RESPONSE: {tool_name} -> {text_response[:120]}...")
            return text_response
        except Exception as e:
            logger.error(f"Error al invocar tool MCP '{tool_name}': {e}")
            # Resetear sesión para forzar reconexión en la próxima petición
            async with self._lock:
                self.session = None
                if self.exit_stack:
                    try:
                        await self.exit_stack.aclose()
                    except Exception:
                        pass
                    self.exit_stack = None
            return f"[Error ejecutando {tool_name}: {str(e)}]"


# Instancia singleton para reutilizar conexión en toda la app
mcp_client = MCPClient()
