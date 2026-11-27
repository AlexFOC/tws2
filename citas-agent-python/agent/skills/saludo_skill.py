import logging
from datetime import datetime
from langchain_core.messages import SystemMessage
from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from ..state import AgentState
from ..formatters.clinical_formatter import ClinicalFormatter

logger = logging.getLogger(__name__)


async def saludo_skill_node(state: AgentState):
    """
    Skill de Saludo y Bienvenida:
    Bienvenida médica cálida, profesional y personalizada para pacientes y usuarios.
    Responde con inteligencia natural si el usuario pregunta la fecha, hora o estado.
    """
    nombre = state.get("user_name") or ""
    ahora = datetime.now()
    dias_esp = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
    meses_esp = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    dia_semana = dias_esp[ahora.weekday()]
    mes = meses_esp[ahora.month - 1]
    fecha_hoy = f"{dia_semana} {ahora.day} de {mes} de {ahora.year}"
    hora_actual = ahora.strftime("%H:%M")

    # Fast-Path Lane 1 para saludos directos (0ms, sin costo ni latencia de LLM)
    last_msg_txt = ""
    if state.get("messages"):
        last_msg_txt = getattr(state["messages"][-1], "content", str(state["messages"][-1])).lower()
    
    es_saludo_simple = any(s in last_msg_txt for s in ["hola", "buenos dias", "buenas tardes", "buenas noches", "saludos"]) and not any(
        k in last_msg_txt for k in ["dia", "día", "hora", "como estas", "cómo estás", "quien eres", "quién eres", "servicios"]
    )
    if es_saludo_simple:
        user_role = str(state.get("user_role") or "ROLE_PACIENTE")
        return {
            "skill_response": ClinicalFormatter.format_saludo(nombre, user_role),
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # Si hay LLM disponible (Gemini u OpenAI), generamos respuesta dinámica pensada
    if is_llm_available():
        llm = get_llm(temperature=0.3, max_tokens=140)
        system_prompt = f"""Eres el Asistente Virtual Inteligente de {settings.CLIENT_NAME_TITLE}.
Hoy es {fecha_hoy}. La hora actual es {hora_actual}.

CONTEXTO:
- Nombre del usuario: {nombre if nombre else 'Paciente'}

INSTRUCCIONES:
1. Si el usuario pregunta qué día es hoy, la hora o cómo estás, respóndele directamente y de forma amigable con la fecha real ({fecha_hoy}, {hora_actual}).
2. Si el usuario solo saluda, dale una bienvenida cordial y cálida usando su nombre si está disponible.
3. Menciona brevemente que puedes ayudarle a consultar médicos especialistas, ver turnos disponibles, agendar citas o revisar su historial.
4. Sé conciso (máximo 2 a 3 oraciones), empático y termina con una pregunta abierta orientada a su salud."""

        try:
            messages = [SystemMessage(content=system_prompt)] + list(state.get("messages", []))
            response = await llm.ainvoke(messages)
            return {
                "skill_response": response.content if isinstance(response.content, str) else str(response.content),
                "redirect_to_asesor": False
            }
        except Exception as e:
            logger.warning(f"Error generando saludo con LLM ({e}), usando fallback predeterminado.")

    # Fallback predeterminado si no hay conexión de IA
    saludo_txt = f"¡Hola {nombre}! " if nombre else "¡Hola! "
    return {
        "skill_response": (
            f"{saludo_txt}Bienvenido al sistema inteligente del **{settings.CLIENT_NAME_TITLE}**.\n\n"
            f"📅 Hoy es **{fecha_hoy}**.\n\n"
            "Puedo colaborarte con:\n"
            "• 🩺 **Buscar médicos:** Consulta especialistas (Cardiología, Pediatría, Medicina General, etc.).\n"
            "• 📅 **Disponibilidad:** Revisa los turnos libres para agendar una cita.\n"
            "• 📋 **Tus citas:** Consulta tu historial de citas programadas.\n"
            "• 📊 **Métricas:** Conoce estadísticas operativas del centro médico.\n\n"
            "¿En qué te puedo colaborar hoy?"
        ),
        "redirect_to_asesor": False
    }
