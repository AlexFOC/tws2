import logging
from langchain_core.messages import SystemMessage
from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from ..state import AgentState

logger = logging.getLogger(__name__)


async def asesor_skill_node(state: AgentState):
    """
    Skill de Transferencia a Recepcionista o Asesor Humano:
    Genera una respuesta cordial informando al paciente que su consulta
    será atendida por recepción o personal administrativo del hospital.
    """
    nombre = state.get("user_name") or ""

    if is_llm_available():
        llm = get_llm(temperature=0.2)
        system_prompt = f"""Eres el Asistente de {settings.CLIENT_NAME_TITLE}.
El usuario ha solicitado hablar con una persona del equipo médico o administrativo.

INSTRUCCIONES:
1. Confirma cálidamente que lo comunicas con el área de recepción o atención al paciente.
2. Si tienes el nombre ({nombre}), personaliza el mensaje de manera empática.
3. Informa que un recepcionista tomará el control en breves momentos."""

        try:
            messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))
            response = await llm.ainvoke(messages)
            return {
                "skill_response": response.content if isinstance(response.content, str) else str(response.content),
                "herramienta_usada": None,
                "resultado_herramienta": None,
                "lane_used": "LANE_2_PREFETCH",
                "redirect_to_asesor": True
            }
        except Exception as e:
            logger.warning(f"Error generando transferencia con LLM ({e}), usando fallback.")

    return {
        "skill_response": (
            "Comprendido. Te estoy comunicando con el equipo de **Recepción y Atención al Paciente** "
            "del Centro Médico para brindarte asistencia personalizada. Un asesor se comunicará contigo en breve."
        ),
        "herramienta_usada": None,
        "resultado_herramienta": None,
        "lane_used": "LANE_1_FAST_PATH",
        "redirect_to_asesor": True
    }
