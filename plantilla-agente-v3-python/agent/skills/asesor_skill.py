from langchain_core.messages import SystemMessage
from langchain_openai import ChatOpenAI
from config.settings import settings
from ..state import AgentState

llm = ChatOpenAI(
    model=settings.MODEL_NAME,
    temperature=0.2,
    api_key=settings.OPENAI_API_KEY or "sk-dummy"
)


async def asesor_skill_node(state: AgentState):
    """
    Skill de Transferencia a Asesor Humano:
    Genera una respuesta cordial informando al usuario que será transferido con un asesor,
    y activa la bandera redirect_to_asesor=True en el estado.
    """
    nombre = state.get("user_name") or ""

    system_prompt = f"""Eres el Asistente de {settings.CLIENT_NAME_TITLE}.
El usuario ha solicitado hablar con una persona o su consulta requiere atención humana especializada.

INSTRUCCIONES:
1. Confirma de manera cálida que lo estás comunicando con un asesor del equipo.
2. Si tienes el nombre del usuario ({nombre}), utilízalo para personalizar la despedida.
3. Informa brevemente que un compañero tomará el control del chat en unos momentos.
4. Mantén el mensaje corto y profesional."""

    messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))
    response = await llm.ainvoke(messages)

    return {
        "skill_response": response.content,
        "redirect_to_asesor": True
    }
