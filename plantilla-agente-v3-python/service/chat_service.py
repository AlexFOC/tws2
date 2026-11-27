import logging
from langchain_core.messages import HumanMessage
from agent.agent import get_agent
from agent.dto import ChatRequest, ChatResponse

logger = logging.getLogger(__name__)


async def process_chat_message(req: ChatRequest) -> ChatResponse:
    """
    Procesa un mensaje entrante mediante el flujo LangGraph compilado.
    Maneja el thread_id para mantener la continuidad conversacional.
    """
    agent = await get_agent()

    # Extraer texto del mensaje
    mensaje_texto = req.message or ""

    # Preparar el estado inicial para la invocación
    initial_state = {
        "messages": [HumanMessage(content=mensaje_texto)] if mensaje_texto else [],
        "user_id": req.id,
        "user_name": req.user_name,
        "button_id": req.buttonId,
        "context": req.context or {}
    }

    # Configuración de hilo de conversación para el checkpointer (Redis o Memoria)
    thread_config = {"configurable": {"thread_id": f"conv_{req.id}"}}

    logger.info(f"📨 Procesando mensaje para usuario={req.id}: '{mensaje_texto}'")

    # Ejecutar el grafo de estado
    final_state = await agent.ainvoke(initial_state, config=thread_config)

    # Extraer la respuesta del skill
    reply_text = final_state.get("skill_response")
    if not reply_text and final_state.get("messages"):
        last_msg = final_state["messages"][-1]
        reply_text = getattr(last_msg, "content", str(last_msg))

    if not reply_text:
        reply_text = "Disculpa, ¿en qué más te puedo colaborar?"

    intencion = final_state.get("intencion")
    redirect_asesor = bool(final_state.get("redirect_to_asesor", False))
    updated_context = final_state.get("context", {})

    logger.info(f"📤 Respuesta generada para usuario={req.id} [intencion={intencion}, asesor={redirect_asesor}]")

    return ChatResponse(
        reply=reply_text,
        intencion=intencion,
        redirect_to_asesor=redirect_asesor,
        context=updated_context
    )
