from langchain_core.messages import SystemMessage
from langchain_openai import ChatOpenAI
from config.settings import settings
from ..state import AgentState

llm = ChatOpenAI(
    model=settings.MODEL_NAME,
    temperature=0.3,
    api_key=settings.OPENAI_API_KEY or "sk-dummy"
)


async def saludo_skill_node(state: AgentState):
    """
    Skill de Saludo:
    Ofrece una bienvenida cálida, natural y personalizada al usuario,
    guiando la conversación con una pregunta abierta.
    """
    nombre = state.get("user_name") or ""
    
    system_prompt = f"""Eres el Asistente Virtual de {settings.CLIENT_NAME_TITLE}.
Tu misión es dar una bienvenida cálida, profesional y ágil.

CONTEXTO:
- Nombre del usuario: {nombre if nombre else 'No especificado aún'}

INSTRUCCIONES:
1. Si conoces el nombre del usuario, salúdalo amablemente por su nombre.
2. Si no lo conoces, da un saludo cordial e invítale a contarte en qué puedes colaborarle hoy.
3. Sé breve (máximo 2 a 3 oraciones).
4. Termina siempre con una pregunta abierta que motive la interacción."""

    messages = [SystemMessage(content=system_prompt)] + state.get("messages", [])
    response = await llm.ainvoke(messages)
    
    return {
        "skill_response": response.content,
        "redirect_to_asesor": False
    }
