from typing import Annotated, Any, Dict, List, Optional, TypedDict
from langgraph.graph.message import add_messages


class AgentState(TypedDict):
    """
    Estado compartido que fluye a través de los nodos del grafo LangGraph.
    """
    # Historial de mensajes acumulado
    messages: Annotated[List[Any], add_messages]

    # Clasificación de la intención detectada
    intencion: Optional[str]

    # Identificación del usuario, rol RBAC y contexto
    user_id: Optional[str]
    user_name: Optional[str]
    user_role: Optional[str]
    button_id: Optional[str]
    context: Optional[Dict[str, Any]]

    # Salida generada por los skills
    skill_response: Optional[str]

    # Metadatos de herramientas MCP y seguridad
    herramienta_usada: Optional[str]
    resultado_herramienta: Optional[Any]
    bloqueado_seguridad: Optional[bool]
    lane_used: Optional[str]
    tool_exec_ms: Optional[float]
    llm_call_1_ms: Optional[float]
    llm_call_2_ms: Optional[float]
    router_ms: Optional[float]

    # Banderas de control de flujo
    redirect_to_asesor: Optional[bool]


def get_last_message(state: AgentState) -> str:
    """Extrae el contenido de texto del último mensaje del historial."""
    messages = state.get("messages", [])
    if not messages:
        return ""
    last = messages[-1]
    if hasattr(last, "content"):
        return str(last.content)
    if isinstance(last, dict):
        return str(last.get("content", ""))
    return str(last)
