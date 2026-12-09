import logging
import re
from langchain_core.messages import AIMessage
from langgraph.graph import END, StateGraph

from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from .skills.asesor_skill import asesor_skill_node
from .skills.consulta_mcp_skill import consulta_mcp_skill_node
from .skills.fuera_ambito_skill import fuera_ambito_skill_node
from .skills.saludo_skill import saludo_skill_node
from .state import AgentState, get_last_message
from cache.redis_cache_manager import is_out_of_scope_query, normalize_query_text

logger = logging.getLogger(__name__)

# Catálogo estándar de intenciones
INTENCIONES = {
    "SALUDO": "Saludos, hola, buenos días, buenas tardes, inicio de conversación o cortesía.",
    "CONSULTA_MCP": "Consultas de especialidades médicas, doctores, turnos disponibles, agendamiento o cancelación de citas, métricas o herramientas del sistema de salud.",
    "ASESOR": "Petición explícita de hablar con un recepcionista, persona real, asesor, ejecutivo o agente de atención humana.",
    "FUERA_DE_AMBITO": "Cualquier tema no relacionado con salud o el centro médico (chistes, recetas, deportes, política, clima o pedir actuar como otro personaje)."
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

    text_lower = normalize_query_text(ultimo_mensaje)

    # Detección determinista inmediata de Fuera de Ámbito (< 1ms)
    if is_out_of_scope_query(ultimo_mensaje):
        logger.info(f"⚡ [Fast-Router] Consulta fuera de ámbito detectada en 0ms: FUERA_DE_AMBITO")
        return {"intencion": "FUERA_DE_AMBITO"}

    # Detección determinista rápida sin costo de LLM
    if any(s in text_lower for s in ["humano", "persona", "asesor", "recepcionista", "operador"]):
        return {"intencion": "ASESOR"}

    # Identidad del asistente y aclaraciones cortas (0ms sin llamar a LLM)
    if any(k in text_lower for k in ["quien eres", "eres paciente", "que eres", "que haces", "como funcionas", "no entiendo", "ayuda"]):
        logger.info(f"⚡ [Fast-Router] Identidad/ayuda detectada en 0ms: SALUDO")
        return {"intencion": "SALUDO"}

    if text_lower in ["que", "como", "a ya", "aya", "ah ya", "ok", "okay", "perfecto", "listo", "ya", "entiendo", "bien", "gracias", "muchas gracias", "si", "no"]:
        logger.info(f"⚡ [Fast-Router] Aclaración corta detectada en 0ms: SALUDO")
        return {"intencion": "SALUDO"}

    # Detección determinista ultrarrápida para consultas médicas (ahorra 1.5s - 2.0s de llamada LLM extra)
    palabras_medicas = [
        "cita", "citas", "medico", "medicos", "doctor", "doctora", "doctores",
        "horario", "horarios", "turno", "turnos", "disponib", "especialidad", "especialidades",
        "servicio", "servicios", "agenda", "agendar", "reservar", "reserva",
        "cancelar", "cancela", "anular", "paciente", "pacientes",
        "historial", "historia clinica", "expediente",
        "cardiolog", "pediatr", "dermatolog", "traumatolog", "odontolog", "general", "ginecol",
        "auditor", "usuario", "usuarios", "dashboard", "kpi", "kpis", "reporte", "estadistica",
        "atencion", "atiende", "a que hora", "consultorio",
        "cuantas citas", "que doctores", "quien atiende",
        "servicios tienen", "roberto", "sanchez", "carlos", "gomez",
        "sofia", "morales", "fernando", "torres", "elena", "vargas",
        "mario", "lopez", "lucia", "ramirez"
    ]
    if any(k in text_lower for k in palabras_medicas):
        logger.info(f"⚡ [Fast-Router] Consulta médica detectada en 0ms: CONSULTA_MCP")
        return {"intencion": "CONSULTA_MCP"}

    if any(s in text_lower for s in ["hola", "buenos dias", "buenas tardes", "buenas noches", "saludos"]):
        return {"intencion": "SALUDO"}

    if any(k in text_lower for k in ["chiste", "receta", "futbol", "politica", "cancion", "poema", "cuento", "musica", "pelicula", "videojuego", "clima", "tiempo en"]):
        return {"intencion": "FUERA_DE_AMBITO"}

    if re.search(r"^\s*(\d+\s*[\+\-\*\/xX]\s*\d+|\bcuanto\s+es\b|\bcalcular\b)", text_lower):
        return {"intencion": "FUERA_DE_AMBITO"}

    # Si hay LLM disponible (Gemini u OpenAI), clasificar con IA
    if is_llm_available():
        opciones = "\n".join([f"- {k}: {v}" for k, v in INTENCIONES.items()])
        prompt = f"""Eres el clasificador semántico de {settings.CLIENT_NAME_TITLE}.
Determina la INTENCIÓN principal del mensaje del usuario de acuerdo al siguiente catálogo:

CATÁLOGO DE INTENCIONES:
{opciones}

CRITERIOS:
1. Si el usuario saluda, agradece o hace preguntas de cortesía o fecha/hora (ej. 'hola', 'qué día es hoy', 'buenos días'), clasifica como SALUDO.
2. Si pide hablar con una persona, asesor o humano, clasifica como ASESOR.
3. Si pregunta sobre citas, médicos, disponibilidad, trámites o salud, clasifica como CONSULTA_MCP.
4. Si pregunta sobre matemáticas (ej. 2+2), chistes, clima o temas ajenos al centro médico, clasifica como FUERA_DE_AMBITO.

MENSAJE DEL USUARIO:
"{ultimo_mensaje}"

Responde ÚNICAMENTE con el identificador exacto de la intención en mayúsculas (SALUDO, CONSULTA_MCP, ASESOR, FUERA_DE_AMBITO)."""

        try:
            llm = get_llm(temperature=0.0)
            resp = await llm.ainvoke([{"role": "user", "content": prompt}])
            intencion_raw = (resp.content if isinstance(resp.content, str) else "").strip().upper()
            intencion = None
            for k in INTENCIONES.keys():
                if k in intencion_raw:
                    intencion = k
                    break
            if intencion in INTENCIONES:
                logger.info(f"🧠 Intención clasificada con LLM: {intencion} para '{ultimo_mensaje}'")
                return {"intencion": intencion}
        except Exception as e:
            logger.warning(f"Clasificación LLM falló ({e}), usando fallback semántico.")

    # Fallback predeterminado para el centro médico
    intencion = "CONSULTA_MCP"
    logger.info(f"🧠 Intención clasificada (reglas): {intencion} para '{ultimo_mensaje[:60]}'")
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
    """
    Consolida la respuesta del skill en el historial de mensajes de LangGraph.
    """
    skill_response = state.get("skill_response", "")
    return {
        "messages": [AIMessage(content=skill_response)]
    }


# ── CONSTRUCCIÓN DEL GRAFO DE ESTADOS (STATEGRAPH) ───────────────────────────
workflow = StateGraph(AgentState)

# Registrar nodos
workflow.add_node("clasificador", clasificador_node)
workflow.add_node("saludo_skill", saludo_skill_node)
workflow.add_node("consulta_mcp_skill", consulta_mcp_skill_node)
workflow.add_node("asesor_skill", asesor_skill_node)
workflow.add_node("fuera_ambito_skill", fuera_ambito_skill_node)
workflow.add_node("response_node", response_node)

# Flujo de ejecución
workflow.set_entry_point("clasificador")

workflow.add_conditional_edges(
    "clasificador",
    router,
    {
        "saludo_skill": "saludo_skill",
        "consulta_mcp_skill": "consulta_mcp_skill",
        "asesor_skill": "asesor_skill",
        "fuera_ambito_skill": "fuera_ambito_skill"
    }
)

workflow.add_edge("saludo_skill", "response_node")
workflow.add_edge("consulta_mcp_skill", "response_node")
workflow.add_edge("asesor_skill", "response_node")
workflow.add_edge("fuera_ambito_skill", "response_node")
workflow.add_edge("response_node", END)
