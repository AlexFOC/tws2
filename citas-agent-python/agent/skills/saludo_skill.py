import logging
from datetime import datetime
from langchain_core.messages import SystemMessage
from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from ..state import AgentState
from ..formatters.clinical_formatter import ClinicalFormatter
from cache.redis_cache_manager import normalize_query_text

logger = logging.getLogger(__name__)


async def saludo_skill_node(state: AgentState):
    """
    Skill de Saludo y Bienvenida:
    Bienvenida médica cálida, profesional y personalizada para pacientes y usuarios.
    Responde determinísticamente en Lane 1 a saludos, identidad y aclaraciones cortas.
    """
    nombre = state.get("user_name") or ""
    user_role = str(state.get("user_role") or "ROLE_PACIENTE")
    ahora = datetime.now()
    dias_esp = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
    meses_esp = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    dia_semana = dias_esp[ahora.weekday()]
    mes = meses_esp[ahora.month - 1]
    fecha_hoy = f"{dia_semana} {ahora.day} de {mes} de {ahora.year}"
    hora_actual = ahora.strftime("%H:%M")

    # Fast-Path Lane 1 para saludos, identidad y aclaraciones cortas (0ms, sin costo ni latencia de LLM)
    last_msg_txt = ""
    if state.get("messages"):
        last_msg_txt = getattr(state["messages"][-1], "content", str(state["messages"][-1]))
    norm_txt = normalize_query_text(last_msg_txt)

    if any(k in norm_txt for k in ["quien eres", "eres paciente", "que eres", "que haces", "como funcionas", "no entiendo", "ayuda"]):
        return {
            "skill_response": ClinicalFormatter.format_identidad(nombre, user_role),
            "herramienta_usada": None,
            "resultado_herramienta": None,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    if norm_txt in ["que", "como", "a ya", "aya", "ah ya", "ok", "okay", "perfecto", "listo", "ya", "entiendo", "bien", "gracias", "muchas gracias", "si", "no"]:
        return {
            "skill_response": ClinicalFormatter.format_aclaracion_corta(user_role),
            "herramienta_usada": None,
            "resultado_herramienta": None,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    es_saludo_simple = any(s in norm_txt for s in ["hola", "buenos dias", "buenas tardes", "buenas noches", "saludos"]) and not any(
        k in norm_txt for k in ["dia", "hora", "como estas", "servicios"]
    )
    if es_saludo_simple:
        return {
            "skill_response": ClinicalFormatter.format_saludo(nombre, user_role),
            "herramienta_usada": None,
            "resultado_herramienta": None,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # Si hay LLM disponible (Gemini u OpenAI), generamos respuesta dinámica sin historia contaminada
    if is_llm_available():
        llm = get_llm(temperature=0.2)
        system_prompt = f"""Eres el Asistente Virtual Inteligente de {settings.CLIENT_NAME_TITLE}.
Hoy es {fecha_hoy}. La hora actual es {hora_actual}.

CONTEXTO:
- Nombre del usuario: {nombre if nombre else 'Usuario'}
- Rol en sesión: {user_role}

INSTRUCCIONES:
1. Si el usuario pregunta qué día es hoy, la hora o cómo estás, respóndele directamente y de forma amigable con la fecha real ({fecha_hoy}, {hora_actual}).
2. Si el usuario pregunta quién eres o saluda, dale una bienvenida cordial adaptada a su rol ({user_role}).
3. Menciona brevemente que puedes ayudarle con el Centro Médico según su rol.
4. Responde en español en máximo 2 o 3 oraciones completas."""

        try:
            # Solo los últimos 2 mensajes válidos para evitar contaminación de errores previos
            clean_msgs = [
                m for m in list(state.get("messages", []))[-4:]
                if len(str(getattr(m, "content", "")).strip()) >= 4
            ][-2:]
            if not clean_msgs and state.get("messages"):
                clean_msgs = [state["messages"][-1]]
            messages = [SystemMessage(content=system_prompt)] + clean_msgs
            response = await llm.ainvoke(messages)
            txt = response.content if isinstance(response.content, str) else str(response.content)
            if txt and len(txt.strip()) >= 12:
                return {
                    "skill_response": txt.strip(),
                    "herramienta_usada": None,
                    "resultado_herramienta": None,
                    "lane_used": "LANE_2_PREFETCH",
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
