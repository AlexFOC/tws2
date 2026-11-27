import json
import logging
from langchain_core.messages import AIMessage, SystemMessage, ToolMessage
from langchain_openai import ChatOpenAI
from config.settings import settings
from client.mcp_client import mcp_client
from ..state import AgentState, get_last_message

logger = logging.getLogger(__name__)

llm = ChatOpenAI(
    model=settings.MODEL_NAME,
    temperature=0,
    api_key=settings.OPENAI_API_KEY or "sk-dummy"
)


async def consulta_mcp_skill_node(state: AgentState):
    """
    Skill de Consulta Integrada con MCP:
    Descubre dinámicamente las herramientas del servidor MCP (por ejemplo el servidor Spring AI
    o FastMCP), permite al modelo invocarlas si es necesario y sintetiza una respuesta final.
    """
    pregunta = get_last_message(state)

    system_prompt = f"""Eres el Asistente Especializado de {settings.CLIENT_NAME_TITLE}.
Tienes acceso a herramientas externas mediante el protocolo MCP para consultar información o ejecutar acciones.

INSTRUCCIONES:
1. Revisa las herramientas disponibles para determinar si alguna puede resolver la petición del usuario.
2. Si requieres usar una herramienta, invócala con los parámetros correspondientes.
3. Si la herramienta retorna un resultado, interprétalo y responde de forma clara y concisa al usuario.
4. Si no requieres herramientas o ninguna coincide, responde con la información general pertinente."""

    # 1. Obtener esquemas de herramientas desde el servidor MCP
    mcp_tools = await mcp_client.list_tools()
    openai_tools = []

    for tool in mcp_tools:
        schema = await mcp_client.get_tool_schema(tool.name)
        if schema:
            openai_tools.append(schema)

    messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))

    # 2. Si hay herramientas MCP disponibles, las enlazamos al LLM
    if openai_tools:
        try:
            llm_with_tools = llm.bind_tools(openai_tools)
            ai_msg = await llm_with_tools.ainvoke(messages)

            # Si el modelo decidió invocar una herramienta
            if ai_msg.tool_calls:
                tool_messages = []
                for tool_call in ai_msg.tool_calls:
                    t_name = tool_call["name"]
                    t_args = tool_call["args"]
                    t_id = tool_call["id"]

                    # Invocar tool en el servidor MCP remoto
                    result_text = await mcp_client.invoke_tool(t_name, t_args)
                    tool_messages.append(ToolMessage(tool_call_id=t_id, content=result_text))

                # Sintetizar la respuesta final con el resultado de la herramienta
                followup_messages = messages + [ai_msg] + tool_messages
                final_response = await llm.ainvoke(followup_messages)
                return {
                    "skill_response": final_response.content,
                    "redirect_to_asesor": False
                }

            # Si el modelo respondió directamente sin invocar tools
            return {
                "skill_response": ai_msg.content,
                "redirect_to_asesor": False
            }
        except Exception as e:
            logger.error(f"Error procesando tools en consulta_mcp_skill: {e}")

    # 3. Fallback en caso de que el MCP no esté disponible o no tenga tools
    resp = await llm.ainvoke(messages)
    return {
        "skill_response": resp.content,
        "redirect_to_asesor": False
    }
