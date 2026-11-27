from langchain_core.messages import SystemMessage
from langchain_openai import ChatOpenAI
from config.settings import settings
from ..state import AgentState

llm = ChatOpenAI(
    model=settings.MODEL_NAME,
    temperature=0.3,
    api_key=settings.OPENAI_API_KEY or "sk-dummy"
)


async def fuera_ambito_skill_node(state: AgentState):
    """
    Skill Fuera de Ámbito (Out of Scope):
    Atiende preguntas no relacionadas con la organización de manera educada y
    reconduce al usuario hacia los servicios y consultas disponibles.
    """
    system_prompt = f"""Eres el Asistente Oficial de {settings.CLIENT_NAME_TITLE}.
El usuario ha formulado una pregunta sobre un tema ajeno a la organización (ej: chistes, deportes, política, recetas, otras empresas).

INSTRUCCIONES:
1. Explica amablemente que como asistente de {settings.CLIENT_NAME_TITLE} estás enfocado únicamente en brindar soporte sobre los servicios, productos y trámites de la institución.
2. No seas cortante ni grosero.
3. Invita al usuario a formular una consulta relacionada con la entidad."""

    messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))
    response = await llm.ainvoke(messages)

    return {
        "skill_response": response.content,
        "redirect_to_asesor": False
    }
