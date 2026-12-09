import logging
from langchain_core.messages import SystemMessage
from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from ..state import AgentState

logger = logging.getLogger(__name__)

_CAPACIDADES_POR_ROL = {
    "ROLE_ADMIN": "consultar métricas hospitalarias, revisar auditorías, gestionar usuarios, ver disponibilidad de médicos y administrar citas",
    "ROLE_MEDICO": "revisar tu agenda clínica, consultar disponibilidad de consultorios y ver información de especialistas",
    "ROLE_PACIENTE": "buscar médicos especialistas, consultar horarios disponibles, y agendar, revisar o cancelar tus citas médicas",
}


async def fuera_ambito_skill_node(state: AgentState):
    """
    Skill Fuera de Ámbito (Out of Scope / Guardrail Estricto con LLM):
    No responde preguntas ajenas al centro médico, pero genera una respuesta
    natural, empática y personalizada mediante el LLM según el rol y la consulta.
    """
    user_name = state.get("user_name") or ""
    raw_role = str(state.get("user_role") or "").strip().upper()
    if "ADMIN" in raw_role:
        user_role = "ROLE_ADMIN"
    elif "MEDIC" in raw_role or "DOCTOR" in raw_role:
        user_role = "ROLE_MEDICO"
    else:
        user_role = "ROLE_PACIENTE"

    capacidades = _CAPACIDADES_POR_ROL[user_role]

    if is_llm_available():
        llm = get_llm(temperature=0.0)
        system_prompt = f"""Eres el Asistente Virtual Oficial de {settings.CLIENT_NAME_TITLE}.
El usuario ({user_name or 'usuario'}, rol: {user_role}) ha escrito algo que se sale completamente del contexto del centro médico.

REGLAS INQUEBRANTABLES:
1. TIENES TERMINANTEMENTE PROHIBIDO responder, resolver, calcular o dar detalles sobre el tema ajeno (ej. si preguntan cuándo nació Messi, NUNCA digas la fecha; si preguntan operaciones matemáticas como 17+23, NUNCA des el resultado).
2. Explica con cortesía y calidez que tu función como asistente del {settings.CLIENT_NAME_TITLE} está dedicada exclusivamente a la salud y la gestión de citas médicas.
3. Menciona de manera natural en qué sí puedes ayudarle ({capacidades}) e invítalo cordialmente a hacer una consulta médica o de turnos."""

        try:
            last_msg = state["messages"][-1:] if state.get("messages") else []
            messages = [SystemMessage(content=system_prompt)] + last_msg
            response = await llm.ainvoke(messages)
            content = response.content if isinstance(response.content, str) else str(response.content)
            if content and len(content.strip()) >= 12:
                return {
                    "skill_response": content.strip(),
                    "herramienta_usada": None,
                    "resultado_herramienta": None,
                    "lane_used": "LANE_2_PREFETCH",
                    "redirect_to_asesor": False
                }
        except Exception as e:
            logger.warning(f"Error generando respuesta fuera_ambito con LLM ({e}), usando fallback.")

    saludo = f"Hola {user_name}, " if user_name else "Hola, "
    return {
        "skill_response": (
            f"{saludo}este es el asistente virtual del **{settings.CLIENT_NAME_TITLE}**, por lo que solo puedo atender "
            f"consultas relacionadas con nuestros servicios médicos. Con gusto puedo ayudarte a {capacidades}; "
            "¿hay algo de esto en lo que te pueda colaborar hoy?"
        ),
        "herramienta_usada": None,
        "resultado_herramienta": None,
        "lane_used": "LANE_1_FAST_PATH",
        "redirect_to_asesor": False
    }
