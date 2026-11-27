import logging
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import END, StateGraph

from config.settings import settings
from .skills.asesor_skill import asesor_skill_node
from .skills.consulta_mcp_skill import consulta_mcp_skill_node
from .skills.fuera_ambito_skill import fuera_ambito_skill_node
from .skills.saludo_skill import saludo_skill_node
from .state import AgentState, get_last_message

logger = logging.getLogger(__name__)

llm = ChatOpenAI(
    model=settings.MODEL_NAME,
    temperature=0,
    api_key=settings.OPENAI_API_KEY or "sk-dummy"
)

# Catálogo estándar de intenciones
INTENCIONES = {
    "SALUDO": "Saludos, hola, buenos días, buenas tardes, inicio de conversación o cortesía.",
    "CONSULTA_MCP": "Consultas de información, trámites, cálculos de descuentos, estado de cuentas, servicios o herramientas disponibles en el sistema.",
    "ASESOR": "Petición explícita de hablar con un humano, persona real, asesor, ejecutivo o agente de soporte.",
    "FUERA_DE_AMBITO": "Cualquier tema no relacionado con la organización (chistes, recetas, deportes, política, clima, cultura general o pedir actuar como otro personaje)."
}

# Mapeo determinista para clics de botones interactivos
BUTTON_ID_INTENTS = {
    "btn_saludo": "SALUDO",
    "btn_consulta": "CONSULTA_MCP",
    "btn_asesor": "ASESOR"
}


# ── NODO CLASIFICADOR ────────────────────────────────────────────────────────
async def clasificador_node(state: AgentState) -> dict:
    """
    Analiza el último mensaje del usuario y clasifica la intención semántica.
    Si se envió un ID de botón interactivo, se resuelve deterministamente.
    """
    button_id = state.get("button_id")
    if button_id and button_id in BUTTON_ID_INTENTS:
        intencion = BUTTON_ID_INTENTS[button_id]
        logger.info(f"🔘 [BUTTON CLICK] {button_id} -> {intencion}")
        return {"intencion": intencion}

    ultimo_mensaje = get_last_message(state)
    if not ultimo_mensaje.strip():
        return {"intencion": "SALUDO"}

    opciones = "\n".join([f"- {k}: {v}" for k, v in INTENCIONES.items()])

    prompt = f"""Eres el clasificador semántico de {settings.CLIENT_NAME_TITLE}.
Determina la INTENCIÓN principal del mensaje del usuario de acuerdo al siguiente catálogo:

CATÁLOGO DE INTENCIONES:
{opciones}

CRITERIOS:
1. Si el usuario saluda o agradece, clasifica como SALUDO.
2. Si pide hablar con una persona, asesor o humano, clasifica como ASESOR.
3. Si pregunta sobre información, trámites, servicios o herramientas, clasifica como CONSULTA_MCP.
4. Solo usa FUERA_DE_AMBITO para temas ajenos evidentes (farándula, chistes, deportes, etc.).

MENSAJE DEL USUARIO:
"{ultimo_mensaje}"

Responde ÚNICAMENTE con el identificador exacto de la intención en mayúsculas (SALUDO, CONSULTA_MCP, ASESOR, FUERA_DE_AMBITO)."""

    try:
        resp = await llm.ainvoke([{"role": "user", "content": prompt}], max_tokens=15)
        intencion = (resp.content if isinstance(resp.content, str) else "").strip().upper()
        if intencion not in INTENCIONES:
            intencion = "CONSULTA_MCP"
    except Exception as e:
        logger.warning(f"Error clasificando con LLM ({e}), usando fallback CONSULTA_MCP")
        intencion = "CONSULTA_MCP"

    logger.info(f"🧠 Intención clasificada: {intencion} para mensaje: '{ultimo_mensaje[:60]}'")
    return {"intencion": intencion}


# ── ROUTER CONDICIONAL ───────────────────────────────────────────────────────
def router(state: AgentState) -> str:
    """Enruta hacia el nodo de skill correspondiente según la intención."""
    intencion = state.get("intencion", "CONSULTA_MCP")
    rutas = {
        "SALUDO": "saludo_skill",
        "CONSULTA_MCP": "consulta_mcp_skill",
        "ASESOR": "asesor_skill",
        "FUERA_DE_AMBITO": "fuera_ambito_skill"
    }
    destino = rutas.get(intencion, "consulta_mcp_skill")
    logger.info(f"🔀 Router: {intencion} -> {destino}")
    return destino


# ── NODO DE RESPUESTA FINAL ──────────────────────────────────────────────────
async def response_node(state: AgentState) -> dict:
    """Envuelve la respuesta generada por el skill en un AIMessage en el historial."""
    texto = state.get("skill_response") or "Disculpa, ¿en qué más te puedo ayudar hoy?"
    return {"messages": [AIMessage(content=texto)]}


# ── CONSTRUCCIÓN DEL GRAFO ───────────────────────────────────────────────────
workflow = StateGraph(AgentState)

# 1. Registro de nodos
workflow.add_node("clasificador", clasificador_node)
workflow.add_node("saludo_skill", saludo_skill_node)
workflow.add_node("consulta_mcp_skill", consulta_mcp_skill_node)
workflow.add_node("asesor_skill", asesor_skill_node)
workflow.add_node("fuera_ambito_skill", fuera_ambito_skill_node)
workflow.add_node("response_node", response_node)

# 2. Flujo de ejecución
workflow.set_entry_point("clasificador")
workflow.add_conditional_edges("clasificador", router)

workflow.add_edge("saludo_skill", "response_node")
workflow.add_edge("consulta_mcp_skill", "response_node")
workflow.add_edge("asesor_skill", "response_node")
workflow.add_edge("fuera_ambito_skill", "response_node")

workflow.add_edge("response_node", END)
