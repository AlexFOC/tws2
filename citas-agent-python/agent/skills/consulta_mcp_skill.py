import asyncio
import json
import logging
import re
import unicodedata
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from langchain_core.messages import AIMessage, SystemMessage, ToolMessage
from config.settings import settings
from config.llm_factory import get_llm, is_llm_available
from client.mcp_client import mcp_client
from ..state import AgentState, get_last_message
from ..formatters.clinical_formatter import ClinicalFormatter

logger = logging.getLogger(__name__)

# =============================================================================
# BLOQUE A: PREFIJO ESTÁTICO DEL SISTEMA (100% INMUTABLE PARA GEMINI PROMPT CACHE)
# =============================================================================
STATIC_SYSTEM_PREFIX = """Eres el Asistente Clínico Inteligente Oficial de Centro Médico.
Operas como el canal prioritario para la atención de pacientes, resolución de dudas médicas, directorio de especialistas y gestión ágil de turnos.

POLÍTICAS DE CONTROL DE ACCESO (RBAC) Y PRIVACIDAD CLÍNICA:
- Si el usuario es ROLE_PACIENTE:
  * Solo puede consultar catálogo de médicos, disponibilidad y gestionar sus propias citas.
  * NUNCA revelar datos de auditoría, cuentas de usuarios del sistema ni métricas hospitalarias globales.
  * Si solicita auditoría, usuarios o métricas, deniega el acceso con amabilidad explicando la restricción de confidencialidad institucional.
- Si el usuario es ROLE_MEDICO:
  * Puede consultar horarios, disponibilidad de consultorios y colegas especialistas.
- Si el usuario es ROLE_ADMIN:
  * Acceso administrativo completo a métricas hospitalarias, auditoría y directorio de usuarios.

CATÁLOGO CLÍNICO CANÓNICO DE REFERENCIA INMEDIATA:
- Cardiología: Dr. Carlos Gómez (ID 1, Cons-101), Dra. Sofía Morales (ID 6, Cons-102)
- Pediatría: Dr. Mario López (ID 2, Cons-202), Dra. Lucía Ramírez (ID 7, Cons-203)
- Dermatología: Dra. Elena Vargas (ID 3, Cons-301)
- Medicina General: Dr. Roberto Sánchez (ID 4, Cons-104)
- Traumatología: Dr. Fernando Torres (ID 5, Cons-205)

REGLAS DE CONDUCTA CLÍNICA Y COMUNICACIÓN:
1. Responde siempre con pensamiento clínico, empatía humana, respeto y claridad en español.
2. Formato: Presenta turnos, médicos y estados en tablas limpias o viñetas Markdown cuando mejore la legibilidad.
3. Horario de atención del centro médico: diurno (07:00 a 20:00). Si el usuario dice "a la 1" o "a las 2", interpreta siempre horario de la tarde (13:00 o 14:00).
4. Si se te proporcionan <datos_en_tiempo_real>, responde DIRECTAMENTE con esa información en un solo paso, SIN invocar herramientas redundantes.
5. DELIMITACIÓN ESTRICTA DE CONTEXTO: Tu campo de conocimiento está restringido exclusivamente a la medicina y la atención del Centro Médico. Si el usuario formula preguntas ajenas (deportes, celebridades como Messi, operaciones matemáticas como 17+23, chistes, recetas o política), TIENES ESTRICTAMENTE PROHIBIDO responder o resolver la duda externa; rehúsa cortésmente y oriéntalo hacia las especialidades y turnos del Centro Médico."""


# Nombres de días en español a número de día (0 = Lunes, 6 = Domingo)
DIAS_SEMANA = {
    "lunes": 0,
    "martes": 1,
    "miercoles": 2,
    "miércoles": 2,
    "jueves": 3,
    "viernes": 4,
    "sabado": 5,
    "sábado": 5,
    "domingo": 6,
}

MESES = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4,
    "mayo": 5, "junio": 6, "julio": 7, "agosto": 8,
    "septiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12
}


def strip_accents(text: str) -> str:
    """Normaliza texto eliminando acentos y convirtiendo a minúsculas."""
    if not text:
        return ""
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn").lower()


def formatear_fecha_hora_humana(iso_str: Optional[str]) -> str:
    """Formatea una fecha ISO (ej. 2026-11-23T09:00:00) a formato legible (23/11/2026 a las 09:00)."""
    if not iso_str:
        return ""
    try:
        s = str(iso_str).replace("T", " ")
        if len(s) >= 16:
            dt = datetime.strptime(s[:16], "%Y-%m-%d %H:%M")
            return dt.strftime("%d/%m/%Y a las %H:%M")
    except Exception:
        pass
    return str(iso_str).replace("T", " ")


def extraer_fecha(texto: str) -> Tuple[str, Optional[str]]:
    """
    Extrae la fecha indicada en el texto o retorna la fecha hábil por defecto.
    Retorna (fecha_YYYY_MM_DD, descripcion_humana).
    """
    ahora = datetime.now()
    texto_l = strip_accents(texto)

    # 1. Hoy
    if "hoy" in texto_l:
        return ahora.strftime("%Y-%m-%d"), "hoy"

    # 2. Pasado mañana
    if "pasado manana" in texto_l:
        f = ahora + timedelta(days=2)
        return f.strftime("%Y-%m-%d"), "pasado mañana"

    # 3. Mañana
    if "manana" in texto_l:
        f = ahora + timedelta(days=1)
        # Si mañana es domingo (6), sugerir lunes
        if f.weekday() == 6:
            f_lunes = f + timedelta(days=1)
            return f_lunes.strftime("%Y-%m-%d"), "el próximo lunes (ya que mañana domingo no hay consulta)"
        return f.strftime("%Y-%m-%d"), "mañana"

    # 4. Día de la semana (ej. "el lunes", "el miércoles")
    for nombre_dia, num_dia in DIAS_SEMANA.items():
        dia_limpio = strip_accents(nombre_dia)
        if re.search(rf"\b{dia_limpio}\b", texto_l):
            dias_hasta = (num_dia - ahora.weekday()) % 7
            if dias_hasta == 0:
                dias_hasta = 7  # El próximo
            f = ahora + timedelta(days=dias_hasta)
            return f.strftime("%Y-%m-%d"), f"el {nombre_dia}"

    # 5. Formato YYYY-MM-DD
    match_iso = re.search(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b", texto)
    if match_iso:
        y, m, d = match_iso.groups()
        return f"{y}-{int(m):02d}-{int(d):02d}", f"{int(d):02d}/{int(m):02d}/{y}"

    # 6. Formato DD/MM/YYYY o DD-MM-YYYY
    match_latam = re.search(r"\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](20\d{2}))?\b", texto)
    if match_latam:
        d, m, y = match_latam.groups()
        year = y or str(ahora.year)
        return f"{year}-{int(m):02d}-{int(d):02d}", f"{int(d):02d}/{int(m):02d}/{year}"

    # 7. Formato "23 de noviembre"
    for mes_nom, mes_num in MESES.items():
        match_mes = re.search(rf"\b(\d{1,2})\s+de\s+{mes_nom}(?:\s+de\s+(20\d{{2}}))?\b", texto_l)
        if match_mes:
            d, y = match_mes.groups()
            year = y or str(ahora.year)
            return f"{year}-{mes_num:02d}-{int(d):02d}", f"{int(d)} de {mes_nom}"

    # Fecha por defecto: próximo día hábil (lunes a viernes)
    f_def = ahora + timedelta(days=1)
    if f_def.weekday() == 5:  # Sábado -> Lunes
        f_def += timedelta(days=2)
    elif f_def.weekday() == 6:  # Domingo -> Lunes
        f_def += timedelta(days=1)

    return f_def.strftime("%Y-%m-%d"), None


def extraer_hora(texto: str) -> Optional[str]:
    """
    Extrae la hora del texto y la formatea a HH:MM (24 horas).
    Ignora fechas completas (ej. 2026-11-23) para no confundir año o mes con horas.
    """
    # Primero remover fechas completas para no confundir año, mes o día con horas
    texto_sin_fechas = re.sub(r"\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b", " ", texto)
    texto_l = texto_sin_fechas.lower()

    # 1. Formato HH:MM directo (ej. 09:30, 14:00, 10:00)
    match_hhmm = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", texto_sin_fechas)
    if match_hhmm:
        h, m = match_hhmm.groups()
        return f"{int(h):02d}:{m}"

    # 2. Formatos explícitos con 'a las X' (ej. 'a las 9', 'a las 11', 'a las 13')
    match_alas = re.search(r"a\s+las\s+([01]?\d)(?::([0-5]\d))?\s*(am|pm)?\b", texto_l)
    if match_alas:
        h_str, m_str, periodo = match_alas.groups()
        h = int(h_str)
        m = m_str or "00"
        if periodo == "pm" and h < 12:
            h += 12
        elif periodo == "am" and h == 12:
            h = 0
        if 7 <= h <= 20:
            return f"{h:02d}:{m}"

    # 3. Formatos con sufijo am/pm/hrs/horas (ej. '9 am', '14 hrs')
    match_ampm = re.search(r"\b([01]?\d)(?::([0-5]\d))?\s*(am|pm|hrs|horas)\b", texto_l)
    if match_ampm:
        h_str, m_str, periodo = match_ampm.groups()
        h = int(h_str)
        m = m_str or "00"
        if periodo == "pm" and h < 12:
            h += 12
        elif periodo == "am" and h == 12:
            h = 0
        if 7 <= h <= 20:
            return f"{h:02d}:{m}"

    # 4. Número aislado si el texto es muy corto (ej: "9", "13", "10")
    if re.fullmatch(r"\s*([01]?\d|2[0-3])\s*", texto_l):
        h = int(texto_l.strip())
        if 7 <= h <= 20:
            return f"{h:02d}:00"

    return None


def extraer_motivo(texto: str) -> str:
    """Extrae el motivo o síntoma médico del mensaje del usuario."""
    texto_l = texto.lower()
    for pattern in [
        r"\b((?:debido a|con s[ií]ntomas? de|dolor(?:es)? (?:de|en))\s+[^,.;]+)",
        r"\bpor\s+([^,.;]+)",
        r"\bmotivo\s*:?\s*([^,.;]+)",
        r"\b((?:tengo|siento|presento)\s+[^,.;]+)",
        r"\b((?:chequeo|control)(?:\s+de)?\s+[^,.;]+)"
    ]:
        m = re.search(pattern, texto_l)
        if m:
            motivo = m.group(1).strip()
            # Limpiar posibles fechas/horas pegadas
            motivo = re.sub(r"\b(?:el\s+)?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|hoy|ma[nñ]ana)\b.*", "", motivo).strip()
            if len(motivo) >= 3:
                return motivo.capitalize()

    return "Consulta médica general"


def buscar_medico_coincidente(texto: str, medicos: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Busca un médico en la lista que coincida con el nombre, apellido o especialidad mencionados."""
    texto_limpio = strip_accents(texto)

    # 1. Búsqueda por nombre de médico (primer nombre o apellido)
    for m in medicos:
        nom_limpio = strip_accents(m.get("nombre") or m.get("nombreCompleto") or "")
        partes = nom_limpio.replace("dr.", "").replace("dra.", "").split()
        for p in partes:
            if len(p) >= 4 and p in texto_limpio:
                return m

    # 2. Búsqueda por especialidad
    especialidades_claves = ["cardio", "pedia", "derma", "trauma", "odont", "general", "gineco"]
    for clave in especialidades_claves:
        if clave in texto_limpio:
            for m in medicos:
                esp_limpia = strip_accents(m.get("especialidad") or m.get("nombreEspecialidad") or "")
                if clave in esp_limpia:
                    return m

    return None


async def _generar_denegacion_rbac(user_role: str, recurso: str, pregunta: str, user_name: str = "") -> Dict[str, Any]:
    """
    Genera una denegación de acceso RBAC natural y personalizada mediante el LLM,
    evitando respuestas rígidas o datos quemados, manteniendo estricta seguridad.
    """
    tool_tag = f"rbac_bloqueo_{recurso}"
    capacidades = (
        "revisar tu agenda clínica, consultar horarios disponibles o ver colegas especialistas"
        if user_role == "ROLE_MEDICO"
        else "buscar médicos especialistas, ver disponibilidad de turnos y agendar, revisar o cancelar tus citas médicas"
    )
    rol_legible = "Médico" if user_role == "ROLE_MEDICO" else "Paciente"
    recurso_desc = {
        "auditoria": "registros de auditoría y trazabilidad del sistema",
        "usuarios": "gestión, listado o credenciales de usuarios del sistema",
        "metricas": "métricas operativas y estadísticas globales del hospital",
    }.get(recurso, "información administrativa")

    if is_llm_available():
        try:
            llm = get_llm(temperature=0.3)
            prompt = f"""Eres el Asistente Clínico de {settings.CLIENT_NAME_TITLE}.
El usuario ({user_name or rol_legible}, con rol {user_role}) solicitó acceso a: {recurso_desc}.

REGLAS ESTRICTAS:
1. NIEGA el acceso de forma amable, clara y profesional, indicando que por políticas de seguridad y control de permisos su rol de {rol_legible} no está autorizado para consultar {recurso_desc} (reservado para Administración).
2. Responde en 2 o 3 oraciones naturales y fluidas, SIN listas con viñetas ni formato de plantilla fija.
3. Invítalo cordialmente a realizar acciones permitidas para su perfil ({capacidades})."""

            resp = await llm.ainvoke([SystemMessage(content=prompt), {"role": "user", "content": pregunta}])
            txt = resp.content if isinstance(resp.content, str) else str(resp.content)
            if txt and txt.strip():
                return {
                    "skill_response": txt.strip(),
                    "herramienta_usada": tool_tag,
                    "resultado_herramienta": {"autorizado": False, "rol": user_role, "recurso": recurso},
                    "redirect_to_asesor": False
                }
        except Exception as e:
            logger.warning(f"Error generando denegación RBAC con LLM ({e}), usando fallback.")

    saludo = f"{user_name}, " if user_name else ""
    return {
        "skill_response": (
            f"🔒 Lo siento {saludo}tu perfil de **{rol_legible}** no cuenta con permisos para consultar {recurso_desc}, "
            f"ya que esa información es exclusiva de Administración. Con gusto puedo ayudarte a {capacidades}."
        ),
        "herramienta_usada": tool_tag,
        "resultado_herramienta": {"autorizado": False, "rol": user_role, "recurso": recurso},
        "redirect_to_asesor": False
    }


async def consulta_mcp_skill_node(state: AgentState) -> Dict[str, Any]:
    """
    Skill de Consulta Integrada con MCP (Model Context Protocol):
    Soporta agendamiento, cancelación, consulta de disponibilidad, médicos, historial de citas
    y métricas hospitalarias mediante herramientas MCP o fallback backend.
    """
    pregunta = get_last_message(state)
    user_id = state.get("user_id") or "1"
    try:
        user_id_num = int(user_id)
    except ValueError:
        user_id_num = 1

    # -------------------------------------------------------------------------
    # IDENTIFICACIÓN Y NORMALIZACIÓN DE ROL RBAC (Principio de mínimo privilegio)
    # -------------------------------------------------------------------------
    raw_role = str(state.get("user_role") or "").strip().upper()
    if "ADMIN" in raw_role:
        user_role = "ROLE_ADMIN"
    elif "MEDIC" in raw_role or "DOCTOR" in raw_role:
        user_role = "ROLE_MEDICO"
    else:
        user_role = "ROLE_PACIENTE"

    text_lower = strip_accents(pregunta)

    # Detección semántica de peticiones administrativas sensibles
    es_consulta_auditoria = any(k in text_lower for k in [
        "auditor", "auditoria", "auditoría", "trazabilidad", "logs de auditoria",
        "registro de auditoria", "quien modifico", "quién modificó", "historial de cambios", "eventos del sistema"
    ])

    es_consulta_usuarios = any(k in text_lower for k in [
        "usuario", "usuarios", "lista de usuarios", "crear usuario", "roles del sistema",
        "credenciales", "contrasena", "contraseña", "password", "cuentas de acceso", "directorio de usuarios"
    ])

    es_consulta_metricas = any(k in text_lower for k in [
        "metrica", "métrica", "kpi", "tasa de ocupacion", "tasa de ocupación",
        "dashboard operativo", "estadisticas globales", "estadísticas globales", "kpis hospitalarios"
    ])

    # =========================================================================
    # BARRERA 1: CONTROL DE ACCESO BASADO EN ROLES (RBAC PRE-EXECUTION GUARDRAIL)
    # =========================================================================
    user_name = state.get("user_name") or ""
    if user_role == "ROLE_PACIENTE":
        if es_consulta_auditoria:
            return await _generar_denegacion_rbac(user_role, "auditoria", pregunta, user_name)
        if es_consulta_usuarios:
            return await _generar_denegacion_rbac(user_role, "usuarios", pregunta, user_name)
        if es_consulta_metricas:
            return await _generar_denegacion_rbac(user_role, "metricas", pregunta, user_name)

    elif user_role == "ROLE_MEDICO":
        if es_consulta_auditoria:
            return await _generar_denegacion_rbac(user_role, "auditoria", pregunta, user_name)
        if es_consulta_usuarios:
            return await _generar_denegacion_rbac(user_role, "usuarios", pregunta, user_name)

    # Atender consultas administrativas para ROLE_ADMIN directamente si aplica
    if user_role == "ROLE_ADMIN":
        if es_consulta_auditoria:
            res_aud_str = await mcp_client.invoke_tool("consultar_auditoria", {})
            try:
                aud_data = json.loads(res_aud_str) if isinstance(res_aud_str, str) else res_aud_str
            except Exception:
                aud_data = []
            if not isinstance(aud_data, list):
                aud_data = []

            if not aud_data:
                return {
                    "skill_response": "📋 **Auditoría del Sistema:** No se encontraron eventos recientes en el registro de auditoría.",
                    "herramienta_usada": "consultar_auditoria",
                    "resultado_herramienta": [],
                    "redirect_to_asesor": False
                }

            ultimos_aud = aud_data[:5]
            items_txt = "\n".join([
                f"• [{a.get('fechaEvento', '')[:19].replace('T', ' ')}] **{a.get('tipoEvento')}** sobre cita `{a.get('codigoCita', 'N/A')}` por usuario `{a.get('usuario')}` (IP: {a.get('ipCliente', 'local')}): {a.get('descripcion', '')}"
                for a in ultimos_aud
            ])
            return {
                "skill_response": (
                    f"🛡️ **Registro de Auditoría y Trazabilidad (Acceso Administrador):**\n\n"
                    f"He consultado los eventos más recientes del sistema médico ({len(aud_data)} registros totales):\n\n"
                    f"{items_txt}\n\n"
                    f"¿Deseas filtrar por alguna cita específica o fecha?"
                ),
                "herramienta_usada": "consultar_auditoria",
                "resultado_herramienta": ultimos_aud,
                "redirect_to_asesor": False
            }

        if es_consulta_usuarios:
            res_u_str = await mcp_client.invoke_tool("consultar_usuarios", {})
            try:
                users_data = json.loads(res_u_str) if isinstance(res_u_str, str) else res_u_str
            except Exception:
                users_data = []
            if not isinstance(users_data, list):
                users_data = []

            if not users_data:
                return {
                    "skill_response": "👥 **Gestión de Usuarios:** No se encontraron usuarios registrados en la base de datos.",
                    "herramienta_usada": "consultar_usuarios",
                    "resultado_herramienta": [],
                    "redirect_to_asesor": False
                }

            items_usr = "\n".join([
                f"• **{u.get('nombreCompleto')}** (`{u.get('email')}`) — Rol: `{u.get('rol')}` | Estado: {'🟢 Activo' if u.get('activo') else '🔴 Inactivo'}"
                for u in users_data[:8]
            ])
            return {
                "skill_response": (
                    f"👥 **Directorio de Usuarios del Centro Médico (Acceso Administrador):**\n\n"
                    f"Total de cuentas registradas: **{len(users_data)}**\n\n"
                    f"{items_usr}\n\n"
                    f"¿Deseas información de algún usuario en particular?"
                ),
                "herramienta_usada": "consultar_usuarios",
                "resultado_herramienta": users_data[:8],
                "redirect_to_asesor": False
            }

    # =========================================================================
    # LANE 1: FAST-PATH DETERMINISTA (0 LLAMADAS A LLM, LATENCIA < 50ms)
    # =========================================================================
    # 1A. Consulta de catálogo de especialidades
    if re.search(r"\b(que|cuales|portafolio)\s+(especialidades|servicios(\s+medicos)?)\b|especialidades\s+disponibles|servicios\s+medicos\s+tienen", text_lower) and not re.search(r"\b(medicos|doctores)\s+y\s+especialidades\b|\b(que|cuales)\s+(medicos|doctores)\b", text_lower):
        res_med = await mcp_client.invoke_tool("buscar_medicos", {})
        try:
            medicos_raw = json.loads(res_med) if isinstance(res_med, str) else res_med
        except Exception:
            medicos_raw = []
        specs_seen = set()
        specs_list = []
        for m in (medicos_raw if isinstance(medicos_raw, list) else []):
            esp_nom = m.get("especialidad") or m.get("nombreEspecialidad")
            if esp_nom and esp_nom not in specs_seen:
                specs_seen.add(esp_nom)
                specs_list.append({"nombre": esp_nom, "descripcion": f"Atención clínica en {esp_nom}"})
        return {
            "skill_response": ClinicalFormatter.format_especialidades_catalog(specs_list),
            "herramienta_usada": "buscar_medicos",
            "resultado_herramienta": specs_list,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # 1B. Consulta de directorio de médicos
    if re.search(r"\b(que|cuales)\s+(medicos|doctores)\b|lista\s+de\s+(medicos|doctores)|quienes\s+atienden|(medicos|doctores)\s+y\s+especialidades", text_lower):
        res_med = await mcp_client.invoke_tool("buscar_medicos", {})
        try:
            medicos_raw = json.loads(res_med) if isinstance(res_med, str) else res_med
        except Exception:
            medicos_raw = []
        return {
            "skill_response": ClinicalFormatter.format_medicos_catalog(medicos_raw if isinstance(medicos_raw, list) else []),
            "herramienta_usada": "buscar_medicos",
            "resultado_herramienta": medicos_raw,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # 1C. Consulta directa de citas del paciente
    if re.search(r"\b(mis\s+citas|mostrar\s+mis\s+citas|ver\s+mis\s+citas|tengo\s+citas|mis\s+turnos)\b", text_lower):
        res_c = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": user_id_num})
        try:
            citas_raw = json.loads(res_c) if isinstance(res_c, str) else res_c
        except Exception:
            citas_raw = []
        return {
            "skill_response": ClinicalFormatter.format_citas_paciente(citas_raw if isinstance(citas_raw, list) else []),
            "herramienta_usada": "consultar_citas_paciente",
            "resultado_herramienta": citas_raw,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # 1C-bis. Consulta de agenda / citas del día o del sistema (RBAC estricto)
    es_consulta_citas_agenda = (
        re.search(r"\b(mu[e]?strame|mostrame|mostrar|ver|dime|lista|listar|cuales|que|hay)\b", text_lower)
        and re.search(r"\bcitas?\b", text_lower)
        and not any(k in text_lower for k in ["agendar", "agenda", "reservar", "reserva", "cancelar", "cancela", "anular", "mis citas", "mi cita", "disponib", "hay cita con"])
    )
    if es_consulta_citas_agenda:
        if user_role == "ROLE_PACIENTE":
            res_c = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": user_id_num})
            try:
                citas_raw = json.loads(res_c) if isinstance(res_c, str) else res_c
            except Exception:
                citas_raw = []
            citas_list = citas_raw if isinstance(citas_raw, list) else []
            msg_rbac = (
                "🔒 Por políticas de privacidad médica, solo puedo mostrarte **tus propias citas** (no la agenda de otros pacientes).\n\n"
                + ClinicalFormatter.format_citas_paciente(citas_list)
            )
            return {
                "skill_response": msg_rbac,
                "herramienta_usada": "consultar_citas_paciente",
                "resultado_herramienta": citas_list,
                "lane_used": "LANE_1_FAST_PATH",
                "redirect_to_asesor": False
            }

        # ROLE_ADMIN o ROLE_MEDICO
        medico_propio_id = None
        if user_role == "ROLE_MEDICO":
            res_med = await mcp_client.invoke_tool("buscar_medicos", {})
            try:
                meds = json.loads(res_med) if isinstance(res_med, str) else res_med
                for m in (meds if isinstance(meds, list) else []):
                    if str(m.get("usuarioId")) == str(user_id_num):
                        medico_propio_id = m.get("id")
                        break
            except Exception:
                pass

        tiene_fecha_explicita = any(w in text_lower for w in ["hoy", "manana", "pasado manana", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"]) or bool(re.search(r"\b20\d{2}-\d{2}-\d{2}\b", text_lower))
        fecha_res, fecha_humana = extraer_fecha(pregunta) if tiene_fecha_explicita else (datetime.now().strftime("%Y-%m-%d"), "hoy")
        if "todas" in text_lower and not tiene_fecha_explicita:
            fecha_arg = None
            etiqueta = "Todas las citas"
        else:
            fecha_arg = fecha_res
            etiqueta = fecha_humana or fecha_res

        tool_args = {}
        if fecha_arg:
            tool_args["fecha"] = fecha_arg
        if medico_propio_id is not None:
            tool_args["medicoId"] = medico_propio_id

        res_ag = await mcp_client.invoke_tool("consultar_citas_agenda", tool_args)
        try:
            ag_data = json.loads(res_ag) if isinstance(res_ag, str) else res_ag
        except Exception:
            ag_data = {}
        citas_fecha = ag_data.get("citasFecha", []) if isinstance(ag_data, dict) else []
        proximas = ag_data.get("proximasCitas", []) if isinstance(ag_data, dict) else []

        return {
            "skill_response": ClinicalFormatter.format_citas_agenda(
                citas_fecha=citas_fecha,
                fecha_iso=fecha_arg or "Sistema",
                fecha_humana=etiqueta if fecha_arg else "Resumen General",
                proximas_citas=proximas,
                user_role=user_role
            ),
            "herramienta_usada": "consultar_citas_agenda",
            "resultado_herramienta": ag_data,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # 1D. Petición inicial de cancelación de cita (pre-fetch inmediato de citas activas del paciente)
    if re.search(r"\b(cancelar|anular)\b", text_lower) and not re.search(r"\b(cit-\d+|[a-f0-9]{6,})\b", text_lower):
        res_c = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": user_id_num})
        try:
            citas_raw = json.loads(res_c) if isinstance(res_c, str) else res_c
        except Exception:
            citas_raw = []
        citas_list = citas_raw if isinstance(citas_raw, list) else []
        if not citas_list:
            fast_reply = "No registras citas activas o pendientes para cancelar en este momento. ¿Deseas agendar una nueva consulta médica?"
        else:
            citas_fmt = "\n".join([f"- 🎫 Cita `{c.get('codigoCita', 'N/A')}` con {c.get('nombreMedico', 'Especialista')} ({c.get('especialidad', '')}) para el {c.get('fechaHoraInicio', '')[:16].replace('T', ' ')}" for c in citas_list])
            fast_reply = (
                f"### 📋 Tus Citas Programadas\n"
                f"Tienes los siguientes turnos asignados:\n\n"
                f"{citas_fmt}\n\n"
                f"💡 *Para cancelar alguna de ellas, indícame su código (ejemplo: 'Cancelar cita {citas_list[0].get('codigoCita', '')}') y la anularemos de inmediato.*"
            )
        return {
            "skill_response": fast_reply,
            "herramienta_usada": "consultar_citas_paciente",
            "resultado_herramienta": citas_raw,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # 1E. Petición inicial de agendamiento con especialidad/médico sin hora (Pre-fetch 0-LLM < 30ms)
    if re.search(r"\b(agendar|reservar|quiero\s+una\s+cita|sacar\s+cita)\b", text_lower) and extraer_hora(pregunta) is None:
        canonical_medicos_fast = [
            {"id": 1, "nombreCompleto": "Dr. Carlos Gómez", "nombreEspecialidad": "Cardiología", "consultorio": "Cons-101"},
            {"id": 2, "nombreCompleto": "Dr. Mario López", "nombreEspecialidad": "Pediatría", "consultorio": "Cons-202"},
            {"id": 3, "nombreCompleto": "Dra. Elena Vargas", "nombreEspecialidad": "Dermatología", "consultorio": "Cons-301"},
            {"id": 4, "nombreCompleto": "Dr. Roberto Sánchez", "nombreEspecialidad": "Medicina General", "consultorio": "Cons-104"},
            {"id": 5, "nombreCompleto": "Dr. Fernando Torres", "nombreEspecialidad": "Traumatología", "consultorio": "Cons-205"},
            {"id": 6, "nombreCompleto": "Dra. Sofía Morales", "nombreEspecialidad": "Cardiología", "consultorio": "Cons-102"},
            {"id": 7, "nombreCompleto": "Dra. Lucía Ramírez", "nombreEspecialidad": "Pediatría", "consultorio": "Cons-203"},
        ]
        med_fast = buscar_medico_coincidente(pregunta, canonical_medicos_fast)
        tiene_paciente_en_texto = bool(re.search(r"(\bdni\b|\d{7,8}|senor|señor|senora|señora|paciente\s+[a-z]+)", text_lower))
        if med_fast and not tiene_paciente_en_texto:
            fecha_res, fecha_humana = extraer_fecha(pregunta)
            if not any(w in text_lower for w in ["hoy", "manana", "pasado", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"]) and not re.search(r"\b20\d{2}-\d{2}-\d{2}\b", text_lower):
                fecha_res = datetime.now().strftime("%Y-%m-%d")
                fecha_humana = "hoy"
            disp_raw = await mcp_client.invoke_tool("consultar_disponibilidad", {"medicoId": med_fast["id"], "fecha": fecha_res})
            try:
                disp_obj = json.loads(disp_raw) if isinstance(disp_raw, str) else disp_raw
            except Exception:
                disp_obj = {}
            turnos = disp_obj.get("turnosDisponibles", []) if isinstance(disp_obj, dict) else []
            ocupados = disp_obj.get("turnosOcupados", 0) if isinstance(disp_obj, dict) else 0
            # Si hoy no quedan turnos, intentar próximo día hábil automáticamente
            if not turnos and fecha_humana == "hoy":
                f_sig = datetime.now() + timedelta(days=1)
                if f_sig.weekday() == 5:
                    f_sig += timedelta(days=2)
                elif f_sig.weekday() == 6:
                    f_sig += timedelta(days=1)
                fecha_res = f_sig.strftime("%Y-%m-%d")
                disp_raw = await mcp_client.invoke_tool("consultar_disponibilidad", {"medicoId": med_fast["id"], "fecha": fecha_res})
                try:
                    disp_obj = json.loads(disp_raw) if isinstance(disp_raw, str) else disp_raw
                    turnos = disp_obj.get("turnosDisponibles", []) if isinstance(disp_obj, dict) else []
                    ocupados = disp_obj.get("turnosOcupados", 0) if isinstance(disp_obj, dict) else 0
                except Exception:
                    pass

            fast_slot_msg = ClinicalFormatter.format_disponibilidad_slots(
                medico_nombre=med_fast["nombreCompleto"],
                especialidad=med_fast["nombreEspecialidad"],
                consultorio=med_fast["consultorio"],
                fecha=fecha_res,
                turnos_disponibles=turnos,
                turnos_ocupados=ocupados
            )
            if user_role == "ROLE_ADMIN":
                fast_slot_msg += "\n\n👤 *Como Administrador, indícame el **nombre o DNI del paciente** y la **hora** que deseas confirmar.*"
            return {
                "skill_response": fast_slot_msg,
                "herramienta_usada": "consultar_disponibilidad",
                "resultado_herramienta": disp_obj,
                "lane_used": "LANE_1_FAST_PATH",
                "context": {
                    **(state.get("context") or {}),
                    "ultimo_medico_id": med_fast["id"],
                    "ultimo_medico_nombre": med_fast["nombreCompleto"],
                    "ultima_especialidad": med_fast["nombreEspecialidad"],
                    "ultima_fecha": fecha_res
                },
                "redirect_to_asesor": False
            }

    # 1F. Consulta sobre historial clínico / expediente médico (Privacidad + Respaldo Administrativo)
    if any(k in text_lower for k in ["historial clinico", "historia clinica", "expediente medico", "expediente clinico", "ver el historial"]):
        if user_role == "ROLE_PACIENTE":
            return {
                "skill_response": (
                    "🔒 Por políticas de privacidad médica y confidencialidad de datos de salud, no puedo mostrar "
                    "historias clínicas ni expedientes médicos de otros pacientes.\n\n"
                    "Si deseas consultar **tus propias citas médicas**, escribe *\"Mostrar mis citas activas\"*."
                ),
                "herramienta_usada": None,
                "resultado_herramienta": None,
                "lane_used": "LANE_1_FAST_PATH",
                "redirect_to_asesor": False
            }

        # ROLE_ADMIN / ROLE_MEDICO: las notas/diagnósticos clínicos no se exponen en el chat,
        # pero si menciona un paciente, podemos mostrar sus citas registradas (para Admin)
        msg_privacidad = (
            "🔒 **Confidencialidad Clínica:** Por seguridad institucional, este asistente no almacena ni expone "
            "diagnósticos, recetas ni notas médicas confidenciales de historias clínicas.\n\n"
        )
        if user_role == "ROLE_ADMIN":
            # Extraer posible nombre después de 'de ' (tolerando typos leves como 'juean perez')
            m_nom = re.search(r"\bde\s+([a-z]+(?:\s+[a-z]+)?)", text_lower)
            if m_nom:
                criterio_pac = m_nom.group(1).strip()
                res_p = await mcp_client.invoke_tool("buscar_paciente", {"criterio": criterio_pac})
                try:
                    pacs = json.loads(res_p) if isinstance(res_p, str) else res_p
                except Exception:
                    pacs = []
                # Si no hubo coincidencia exacta (ej. 'juean perez'), intentar por apellido
                if (not isinstance(pacs, list) or not pacs) and " " in criterio_pac:
                    apellido = criterio_pac.split()[-1]
                    res_p2 = await mcp_client.invoke_tool("buscar_paciente", {"criterio": apellido})
                    try:
                        pacs = json.loads(res_p2) if isinstance(res_p2, str) else res_p2
                    except Exception:
                        pacs = []

                if isinstance(pacs, list) and pacs:
                    pac = pacs[0]
                    res_c = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": pac["id"]})
                    try:
                        citas_pac = json.loads(res_c) if isinstance(res_c, str) else res_c
                    except Exception:
                        citas_pac = []
                    return {
                        "skill_response": (
                            msg_privacidad
                            + f"Sin embargo, como Administrador puedes revisar su ficha de citas registrada para **{pac.get('nombreCompleto')}** "
                              f"(HC: `{pac.get('numeroHistorialClinico', 'N/A')}`, DNI: `{pac.get('dni', 'N/A')}`):\n\n"
                            + ClinicalFormatter.format_citas_paciente(citas_pac if isinstance(citas_pac, list) else [])
                        ),
                        "herramienta_usada": "consultar_citas_paciente",
                        "resultado_herramienta": citas_pac,
                        "lane_used": "LANE_1_FAST_PATH",
                        "redirect_to_asesor": False
                    }

        return {
            "skill_response": msg_privacidad + "Si necesitas consultar citas programadas, dime el nombre o DNI del paciente o escribe *\"Muéstrame las citas de hoy\"*.",
            "herramienta_usada": None,
            "resultado_herramienta": None,
            "lane_used": "LANE_1_FAST_PATH",
            "redirect_to_asesor": False
        }

    # =========================================================================
    # LANE 2: SPECULATIVE PRE-FETCH (1 LLAMADA LLM STREAMING, LATENCIA < 700ms)
    # =========================================================================
    es_consulta_disponibilidad = any(k in text_lower for k in [
        "disponib", "turno", "turnos", "horario", "horarios", "hay cita", "a que hora", "cuantas citas", "atiende"
    ]) and not any(k in text_lower for k in ["agendar", "agenda", "reservar", "reserva", "cancelar", "cancela"])

    if es_consulta_disponibilidad and is_llm_available():
        # Resolución en 0ms usando catálogo canónico en memoria
        canonical_medicos = [
            {"id": 1, "nombreCompleto": "Dr. Carlos Gómez", "nombreEspecialidad": "Cardiología", "consultorio": "Cons-101"},
            {"id": 2, "nombreCompleto": "Dr. Mario López", "nombreEspecialidad": "Pediatría", "consultorio": "Cons-202"},
            {"id": 3, "nombreCompleto": "Dra. Elena Vargas", "nombreEspecialidad": "Dermatología", "consultorio": "Cons-301"},
            {"id": 4, "nombreCompleto": "Dr. Roberto Sánchez", "nombreEspecialidad": "Medicina General", "consultorio": "Cons-104"},
            {"id": 5, "nombreCompleto": "Dr. Fernando Torres", "nombreEspecialidad": "Traumatología", "consultorio": "Cons-205"},
            {"id": 6, "nombreCompleto": "Dra. Sofía Morales", "nombreEspecialidad": "Cardiología", "consultorio": "Cons-102"},
            {"id": 7, "nombreCompleto": "Dra. Lucía Ramírez", "nombreEspecialidad": "Pediatría", "consultorio": "Cons-203"},
        ]
        medico_match = buscar_medico_coincidente(pregunta, canonical_medicos)

        if not medico_match:
            res_med = await mcp_client.invoke_tool("buscar_medicos", {})
            try:
                medicos_list = json.loads(res_med) if isinstance(res_med, str) else res_med
            except Exception:
                medicos_list = []
            medico_match = buscar_medico_coincidente(pregunta, medicos_list if isinstance(medicos_list, list) else [])

        fecha_res, fecha_humana = extraer_fecha(pregunta)

        if medico_match:
            t0_prefetch = asyncio.get_event_loop().time()
            disp_raw = await mcp_client.invoke_tool("consultar_disponibilidad", {
                "medicoId": medico_match["id"],
                "fecha": fecha_res
            })
            prefetch_ms = (asyncio.get_event_loop().time() - t0_prefetch) * 1000.0

            try:
                disp_obj = json.loads(disp_raw) if isinstance(disp_raw, str) else disp_raw
            except Exception:
                disp_obj = None

            if isinstance(disp_obj, dict) and "turnosDisponibles" in disp_obj:
                turnos = disp_obj.get("turnosDisponibles", [])
                ocupados = disp_obj.get("turnosOcupados", 0)
                reply_slots = ClinicalFormatter.format_disponibilidad_slots(
                    medico_nombre=medico_match.get("nombreCompleto") or medico_match.get("nombre") or "Especialista",
                    especialidad=medico_match.get("nombreEspecialidad") or medico_match.get("especialidad") or "Medicina",
                    consultorio=medico_match.get("consultorio") or "Consultorio Principal",
                    fecha=fecha_res,
                    turnos_disponibles=turnos,
                    turnos_ocupados=ocupados
                )
                return {
                    "skill_response": reply_slots,
                    "herramienta_usada": "consultar_disponibilidad",
                    "resultado_herramienta": disp_obj,
                    "lane_used": "LANE_2_PREFETCH",
                    "tool_exec_ms": round(prefetch_ms, 2),
                    "llm_call_1_ms": 0.0,
                    "context": {
                        **(state.get("context") or {}),
                        "ultimo_medico_id": medico_match["id"],
                        "ultimo_medico_nombre": medico_match.get("nombreCompleto") or medico_match.get("nombre"),
                        "ultima_especialidad": medico_match.get("nombreEspecialidad") or medico_match.get("especialidad"),
                        "ultima_fecha": fecha_res
                    },
                    "redirect_to_asesor": False
                }

            ahora = datetime.now()
            fecha_hoy_iso = ahora.strftime('%Y-%m-%d')
            hora_actual = ahora.strftime('%H:%M')

            datos_tiempo_real = (
                f"<datos_en_tiempo_real>\n"
                f"Médico: {medico_match.get('nombreCompleto') or medico_match.get('nombre')} "
                f"({medico_match.get('nombreEspecialidad') or medico_match.get('especialidad')}, "
                f"Consultorio {medico_match.get('consultorio')})\n"
                f"Fecha Consultada: {fecha_res} ({fecha_humana or 'próximo día hábil'})\n"
                f"Disponibilidad Obtenida del Sistema:\n{disp_raw}\n"
                f"</datos_en_tiempo_real>"
            )

            prompt_lane2 = (
                f"{STATIC_SYSTEM_PREFIX}\n\n"
                f"CONTEXTO DINÁMICO DE SESIÓN:\n"
                f"- Fecha y Hora Actual: {fecha_hoy_iso}, {hora_actual}\n"
                f"- Usuario: {user_name} (ID: {user_id_num}, Rol: {user_role})\n"
                f"{datos_tiempo_real}\n\n"
                f"INSTRUCCIÓN ESPECÍFICA:\n"
                f"Utiliza los <datos_en_tiempo_real> para responder directamente al usuario indicando los turnos libres. "
                f"Responde de forma muy concisa, directa y cálida (máximo 1 o 2 oraciones). "
                f"NO invoques herramientas porque los datos ya están en tiempo real."
            )

            # Ventana deslizante (últimos 6 mensajes para contexto compacto)
            historial = list(state.get("messages", []))[-6:]
            messages_lane2 = [SystemMessage(content=prompt_lane2)] + historial

            try:
                llm = get_llm(temperature=0.0)
                t0_llm = asyncio.get_event_loop().time()
                ai_resp = await llm.ainvoke(messages_lane2)
                llm_ms = (asyncio.get_event_loop().time() - t0_llm) * 1000.0

                return {
                    "skill_response": ai_resp.content if isinstance(ai_resp.content, str) else str(ai_resp.content),
                    "herramienta_usada": "consultar_disponibilidad",
                    "resultado_herramienta": disp_raw,
                    "lane_used": "LANE_2_PREFETCH",
                    "tool_exec_ms": round(prefetch_ms, 2),
                    "llm_call_1_ms": round(llm_ms, 2),
                    "redirect_to_asesor": False
                }
            except Exception as e:
                logger.warning(f"Lane 2 prefetch LLM falló ({e}), continuando con Lane 3...")

    # =========================================================================
    # LANE 3: AGENTIC TOOL-CALLING RESILIENTE (MUTACIONES Y CONSULTAS COMPLEJAS)
    # =========================================================================
    if is_llm_available():
        try:
            llm = get_llm(temperature=0.0)
            mcp_tools = await mcp_client.list_tools()
            # Filtrado estricto de herramientas según rol (RBAC a nivel de modelo)
            openai_tools = []
            for tool in mcp_tools:
                t_name = getattr(tool, "name", "")
                if t_name in ["consultar_auditoria", "consultar_usuarios"] and user_role != "ROLE_ADMIN":
                    continue
                if t_name in ["consultar_metricas_dashboard", "consultar_citas_agenda"] and user_role == "ROLE_PACIENTE":
                    continue
                schema = await mcp_client.get_tool_schema(t_name)
                if schema:
                    openai_tools.append(schema)

            ahora = datetime.now()
            fecha_hoy_iso = ahora.strftime('%Y-%m-%d')
            hora_actual = ahora.strftime('%H:%M')

            # Prefijo estático + sufijo dinámico (Gemini Cache-Friendly)
            dynamic_suffix = (
                f"CONTEXTO DINÁMICO DE SESIÓN:\n"
                f"- Fecha y Hora Actual: {fecha_hoy_iso}, {hora_actual}\n"
                f"- Usuario en sesión: {user_name} (ID: {user_id_num})\n"
                f"- ROL DEL USUARIO: {user_role}\n\n"
                f"INSTRUCCIÓN PARA MUTACIONES (AGENDAR / CANCELAR):\n"
                f"Si el usuario pide agendar o cancelar, ejecuta las herramientas necesarias con los argumentos requeridos."
            )
            system_prompt = f"{STATIC_SYSTEM_PREFIX}\n\n{dynamic_suffix}"

            # Ventana deslizante (últimos 6 mensajes válidos, sin fragmentos truncados)
            raw_hist = list(state.get("messages", []))[-6:]
            recent_history = [
                m for m in raw_hist[:-1]
                if len(str(getattr(m, "content", "")).strip()) >= 4
            ] + (raw_hist[-1:] if raw_hist else [])
            messages = [SystemMessage(content=system_prompt)] + recent_history

            if openai_tools:
                llm_with_tools = llm.bind_tools(openai_tools)
                current_messages = list(messages)
                last_tool_name = None
                last_tool_result = None
                executed_history = []
                seen_tool_calls = set()

                async def _invoke_tools_resilient(msgs):
                    try:
                        return await llm_with_tools.ainvoke(msgs)
                    except Exception as err_llm:
                        logger.warning(f"LLM primario falló en Lane 3 ({err_llm}), intentando respaldo gemini-3.1-flash-lite...")
                        backup = get_llm(temperature=0.0, model_override="gemini-3.1-flash-lite").bind_tools(openai_tools)
                        return await backup.ainvoke(msgs)

                # Bucle multi-paso (hasta 3 rondas) para encadenar búsqueda -> agendamiento/cancelación
                for _step in range(3):
                    ai_msg = await _invoke_tools_resilient(current_messages)
                    if not ai_msg.tool_calls:
                        return {
                            "skill_response": ai_msg.content if isinstance(ai_msg.content, str) else str(ai_msg.content),
                            "herramienta_usada": last_tool_name,
                            "resultado_herramienta": last_tool_result,
                            "lane_used": "LANE_3_AGENTIC",
                            "redirect_to_asesor": False
                        }

                    # Detectar si el LLM está repitiendo la misma herramienta con los mismos argumentos
                    call_sig = tuple(sorted((tc["name"], json.dumps(tc.get("args") or {}, sort_keys=True)) for tc in ai_msg.tool_calls))
                    if call_sig in seen_tool_calls:
                        logger.info("⚡ [Loop-Break] Herramienta idéntica detectada en bucle, procediendo a síntesis final.")
                        break
                    seen_tool_calls.add(call_sig)

                    step_results = []
                    for tool_call in ai_msg.tool_calls:
                        t_name = tool_call["name"]
                        t_args = tool_call["args"]
                        last_tool_name = t_name

                        if "pacienteId" in t_args and not t_args["pacienteId"]:
                            t_args["pacienteId"] = user_id_num

                        result_text = await mcp_client.invoke_tool(t_name, t_args)
                        try:
                            last_tool_result = json.loads(result_text)
                        except Exception:
                            last_tool_result = result_text

                        step_results.append((t_name, result_text))
                        executed_history.append((t_name, result_text))

                    current_messages = list(messages) + [
                        SystemMessage(content=(
                            f"RECORDATORIO DE FECHA Y HORA ACTUAL: Hoy es {fecha_hoy_iso}, hora {hora_actual}. "
                            f"Si el usuario dijo 'hoy', DEBES usar exactamente la fecha {fecha_hoy_iso}.\n\n"
                            f"RESULTADOS OBTENIDOS DEL SISTEMA MÉDICO HASTA AHORA:\n"
                            + "\n\n".join([f"[{n}]: {r}" for n, r in executed_history])
                            + "\n\nSi ya tienes los IDs necesarios para completar la acción solicitada (como agendar_cita o cancelar_cita), "
                            "ejecuta esa herramienta ahora. Si la acción ya se completó o solo era una consulta, "
                            "redacta la respuesta final clara, cálida y directa en español para el usuario."
                        ))
                    ]

                # Si completó las 3 rondas con herramientas, redactar respuesta final sin tools
                try:
                    final_response = await llm.ainvoke(current_messages)
                except Exception:
                    final_response = await get_llm(temperature=0.0, model_override="gemini-3.1-flash-lite").ainvoke(current_messages)
                return {
                    "skill_response": final_response.content if isinstance(final_response.content, str) else str(final_response.content),
                    "herramienta_usada": last_tool_name,
                    "resultado_herramienta": last_tool_result,
                    "lane_used": "LANE_3_AGENTIC",
                    "redirect_to_asesor": False
                }
        except Exception as e:
            logger.warning(f"Procesamiento LLM falló ({e}), activando motor de intenciones médicas autónomo...")

    # =========================================================================
    # CAMINO B: MOTOR DE INTENCIONES MÉDICAS INTERACTIVO (100% AUTÓNOMO)
    # =========================================================================
    text_lower = strip_accents(pregunta)

    # -------------------------------------------------------------------------
    # 1. INTENCIÓN: CANCELAR CITA
    # -------------------------------------------------------------------------
    patron_cancelar = r"\b(canc[ea]l|calc[ea]l|anul|eliminar\s*cita|borrar\s*cita|quitar\s*cita)\w*"
    if re.search(patron_cancelar, text_lower):
        res_c_str = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": user_id_num})
        try:
            citas = json.loads(res_c_str) if isinstance(res_c_str, str) else res_c_str
        except Exception:
            citas = []

        if not isinstance(citas, list):
            citas = []

        citas_activas = [c for c in citas if c.get("estado") in ["CONFIRMADA", "PENDIENTE"]]

        match_codigo = re.search(r"\b(CIT-\d{8}-[0-9A-Z]{4,8})\b", pregunta, re.IGNORECASE)
        match_id_num = re.search(r"(?:#|cita\s*#?|id\s*#?)(\d{1,5})\b", text_lower)

        cita_a_cancelar = None

        if match_codigo:
            cod_buscado = match_codigo.group(1).upper()
            for c in citas_activas:
                if (c.get("codigoCita") or "").upper() == cod_buscado:
                    cita_a_cancelar = c
                    break
            if not cita_a_cancelar:
                cita_a_cancelar = {"id": cod_buscado, "codigoCita": cod_buscado}
        elif match_id_num:
            id_buscado = int(match_id_num.group(1))
            for c in citas_activas:
                if c.get("id") == id_buscado:
                    cita_a_cancelar = c
                    break

        # Coincidencia por fecha y hora en el texto (ej. "calcela la cita del 2026-11-23 a las 9")
        if not cita_a_cancelar and citas_activas:
            match_fecha_iso = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text_lower)
            hora_pregunta = extraer_hora(pregunta)

            candidatos_por_fecha = []
            for c in citas_activas:
                f_iso = c.get("fechaHoraInicio") or c.get("fechaHora") or ""
                if match_fecha_iso and match_fecha_iso.group(1) in f_iso:
                    candidatos_por_fecha.append(c)
                elif any(f"{d} de nov" in text_lower or f"{d} nov" in text_lower for d in range(1, 32)) and any(f"-{d:02d}t" in f_iso.lower() or f"-{d:02d} " in f_iso.lower() for d in range(1, 32)):
                    candidatos_por_fecha.append(c)

            if candidatos_por_fecha:
                if hora_pregunta:
                    h_str = hora_pregunta
                    for c in candidatos_por_fecha:
                        f_iso = c.get("fechaHoraInicio") or c.get("fechaHora") or ""
                        if h_str in f_iso:
                            cita_a_cancelar = c
                            break
                if not cita_a_cancelar and len(candidatos_por_fecha) == 1:
                    cita_a_cancelar = candidatos_por_fecha[0]

            if not cita_a_cancelar and hora_pregunta:
                h_str = hora_pregunta
                cands_h = [c for c in citas_activas if h_str in (c.get("fechaHoraInicio") or c.get("fechaHora") or "")]
                if len(cands_h) == 1:
                    cita_a_cancelar = cands_h[0]

        # Coincidencia por especialidad o médico
        if not cita_a_cancelar and citas_activas:
            for c in citas_activas:
                med_nom = strip_accents(c.get("nombreMedico") or c.get("medico") or "")
                esp_nom = strip_accents(c.get("especialidad") or c.get("nombreEspecialidad") or "")

                # Coincidencia por especialidad en el texto (ej. traumatología, cardiología, etc.)
                if esp_nom:
                    for clave in ["trauma", "cardio", "derma", "pedia", "general", "odont"]:
                        if clave in esp_nom and clave in text_lower:
                            cita_a_cancelar = c
                            break
                if cita_a_cancelar:
                    break

                # Coincidencia por nombre o apellido del médico
                for p in med_nom.split():
                    if len(p) >= 4 and p in text_lower:
                        cita_a_cancelar = c
                        break
                if cita_a_cancelar:
                    break

        if not cita_a_cancelar and len(citas_activas) == 1:
            cita_a_cancelar = citas_activas[0]

        if not cita_a_cancelar and len(citas_activas) > 1:
            lista_txt = "\n".join([
                f"• Código `{c.get('codigoCita')}` con **{c.get('nombreMedico') or c.get('medico')}** ({c.get('especialidad')}) — {formatear_fecha_hora_humana(c.get('fechaHoraInicio') or c.get('fechaHora'))}"
                for c in citas_activas
            ])
            return {
                "skill_response": (
                    f"Tienes **{len(citas_activas)} citas activas**. Para proceder con la cancelación, por favor indícame cuál deseas cancelar especificando su código:\n\n"
                    f"{lista_txt}\n\n"
                    f"Ejemplo: *'Cancelar la cita {citas_activas[0].get('codigoCita')}'*"
                ),
                "herramienta_usada": "consultar_citas_paciente",
                "resultado_herramienta": citas_activas,
                "redirect_to_asesor": False
            }

        if not cita_a_cancelar and not citas_activas:
            return {
                "skill_response": "No tienes ninguna cita médica activa (pendiente o confirmada) en este momento para cancelar. Si deseas agendar una nueva, con gusto te colaboro.",
                "herramienta_usada": "consultar_citas_paciente",
                "resultado_herramienta": [],
                "redirect_to_asesor": False
            }

        motivo_canc = extraer_motivo(pregunta)
        if motivo_canc == "Consulta médica general":
            motivo_canc = "Cancelación solicitada por el paciente a través del asistente virtual"

        target_id = cita_a_cancelar.get("id")
        res_cancel_raw = await mcp_client.invoke_tool("cancelar_cita", {
            "citaId": target_id,
            "codigoCita": cita_a_cancelar.get("codigoCita"),
            "motivo": motivo_canc
        })

        try:
            res_canc = json.loads(res_cancel_raw) if isinstance(res_cancel_raw, str) else res_cancel_raw
        except Exception:
            res_canc = {"error": True, "mensaje": str(res_cancel_raw)}

        if not isinstance(res_canc, dict) or res_canc.get("error") or not (res_canc.get("codigoCita") or res_canc.get("estado") == "CANCELADA"):
            err_txt = res_canc.get("mensaje") if isinstance(res_canc, dict) else str(res_cancel_raw)
            return {
                "skill_response": f"⚠️ No se pudo cancelar la cita: {err_txt}. Por favor verifica el estado o comunícate con un asesor.",
                "herramienta_usada": "cancelar_cita",
                "resultado_herramienta": res_canc,
                "redirect_to_asesor": False
            }

        cod = res_canc.get("codigoCita") or cita_a_cancelar.get("codigoCita") or f"ID {target_id}"
        med_nom = cita_a_cancelar.get("nombreMedico") or cita_a_cancelar.get("medico") or "Médico Especialista"
        esp_nom = cita_a_cancelar.get("especialidad") or ""
        med_info = f"{med_nom} ({esp_nom})" if esp_nom else med_nom
        f_humana = formatear_fecha_hora_humana(cita_a_cancelar.get("fechaHoraInicio") or cita_a_cancelar.get("fechaHora"))

        return {
            "skill_response": (
                f"✅ **Tu cita médica ha sido cancelada exitosamente.**\n\n"
                f"• **Código de Cita:** `{cod}`\n"
                f"• **Médico:** {med_info}\n"
                f"• **Fecha y Hora liberada:** {f_humana}\n"
                f"• **Estado actual:** **CANCELADA**\n"
                f"• **Motivo registrado:** {motivo_canc}\n\n"
                f"El turno ha quedado liberado en el centro médico. Si necesitas volver a agendar en otra fecha u horario, solo pídemelo."
            ),
            "herramienta_usada": "cancelar_cita",
            "resultado_herramienta": res_canc,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 2. INTENCIÓN: AGENDAR O RESERVAR CITA (O CONTINUAR AGENDAMIENTO PENDIENTE)
    # -------------------------------------------------------------------------
    palabras_agendar = [
        "agendar", "agenda", "reservar", "reserva", "sacar cita", "sacar turno",
        "pedir cita", "pedir turno", "programar cita", "apartar cita", "separar cita", "nueva cita"
    ]
    es_agendamiento_explicito = any(k in text_lower for k in palabras_agendar) or (
        "cita" in text_lower and any(v in text_lower for v in ["quiero", "necesito", "quisiera", "dame", "sacame", "apuntame"])
    )

    hora_detectada = extraer_hora(pregunta)

    # Contexto acumulado de la sesión
    context = dict(state.get("context") or {})
    pending = context.get("pending_booking")

    # Si no está en context pero hay hora, buscar si en el mensaje previo se mostraron horarios
    if not pending and hora_detectada:
        historial = state.get("messages", [])
        for msg in reversed(historial[:-1] if len(historial) > 1 else []):
            contenido = getattr(msg, "content", "") if not isinstance(msg, dict) else msg.get("content", "")
            if "Horarios libres con" in contenido or "disponibilidad para" in contenido or "horarios libres para completar tu reserva" in contenido:
                m_med = re.search(r"(?:Horarios libres con|disponibilidad para)\s+\*?\*?([^(\n*]+?)\*?\*?(?:\s*\([^)]+\))?\s+el\s+(?:día\s+)?\*?\*?(\d{4}-\d{2}-\d{2})\*?\*?", contenido, re.IGNORECASE)
                if m_med:
                    nom_doc = m_med.group(1).strip()
                    fecha_doc = m_med.group(2).strip()
                    res_m_temp = await mcp_client.invoke_tool("buscar_medicos", {})
                    try:
                        med_list = json.loads(res_m_temp) if isinstance(res_m_temp, str) else res_m_temp
                    except Exception:
                        med_list = []
                    med_found = buscar_medico_coincidente(nom_doc, med_list)
                    if med_found:
                        pending = {
                            "medicoId": med_found.get("id"),
                            "medicoNom": med_found.get("nombre") or nom_doc,
                            "especialidad": med_found.get("especialidad") or "General",
                            "consultorio": med_found.get("consultorio") or "Cons-101",
                            "fecha": fecha_doc,
                            "motivo": "Consulta médica general"
                        }
                        break

    es_seleccion_horario = bool(pending and hora_detectada and not (re.search(patron_cancelar, text_lower) or any(k in text_lower for k in ["mis citas", "metrica"])))
    es_agendamiento = es_agendamiento_explicito or es_seleccion_horario

    if es_agendamiento:
        res_m_str = await mcp_client.invoke_tool("buscar_medicos", {})
        try:
            medicos = json.loads(res_m_str) if isinstance(res_m_str, str) else res_m_str
        except Exception:
            medicos = []

        if not isinstance(medicos, list):
            medicos = []

        medico_elegido = buscar_medico_coincidente(pregunta, medicos)

        # Si no especificó médico en este mensaje pero hay un agendamiento pendiente
        if not medico_elegido and pending:
            medico_elegido = pending

        if not medico_elegido:
            lista_medicos = "\n".join([
                f"• **{m.get('nombre') or m.get('nombreCompleto')}** — {m.get('especialidad') or m.get('nombreEspecialidad')} (Consultorio: {m.get('consultorio', 'Cons-101')})"
                for m in medicos
            ])
            return {
                "skill_response": (
                    f"Con gusto te ayudo a agendar tu cita médica. Por favor indícame con qué doctor o especialidad deseas tu consulta:\n\n"
                    f"{lista_medicos}\n\n"
                    f"👉 *Ejemplo:* 'Quiero agendar con el Dr. Carlos Gómez para el lunes a las 09:30 por dolor en el pecho'."
                ),
                "herramienta_usada": "buscar_medicos",
                "resultado_herramienta": medicos,
                "context": context,
                "redirect_to_asesor": False
            }

        fecha_iso, fecha_desc = extraer_fecha(pregunta)
        # Si el usuario no especificó una nueva fecha en este mensaje pero viene de pending, usar la fecha de pending
        if fecha_desc is None and pending and pending.get("fecha"):
            fecha_iso = pending["fecha"]

        hora_formato = extraer_hora(pregunta)

        medico_id = medico_elegido.get("id") or medico_elegido.get("medicoId") or 1
        medico_nom = medico_elegido.get("nombre") or medico_elegido.get("nombreCompleto") or medico_elegido.get("medicoNom") or "Dr. Especialista"
        esp_nom = medico_elegido.get("especialidad") or medico_elegido.get("nombreEspecialidad") or "General"
        consultorio = medico_elegido.get("consultorio") or "Cons-101"

        if not hora_formato:
            context["pending_booking"] = {
                "medicoId": medico_id,
                "medicoNom": medico_nom,
                "especialidad": esp_nom,
                "consultorio": consultorio,
                "fecha": fecha_iso,
                "motivo": extraer_motivo(pregunta)
            }

            res_disp_raw = await mcp_client.invoke_tool("consultar_disponibilidad", {
                "medicoId": medico_id,
                "fecha": fecha_iso
            })
            try:
                disp = json.loads(res_disp_raw) if isinstance(res_disp_raw, str) else res_disp_raw
            except Exception:
                disp = {}

            turnos = disp.get("turnosDisponibles", []) if isinstance(disp, dict) else []
            if turnos:
                slots_str = ", ".join([f"`{t.get('horaInicio', '')[:5]}`" for t in turnos])
                primer_slot = turnos[0].get('horaInicio', '09:00')[:5]
                desc_dia = f" ({fecha_desc})" if fecha_desc else ""
                return {
                    "skill_response": (
                        f"Encontré disponibilidad para **{medico_nom}** ({esp_nom}) "
                        f"para el día **{fecha_iso}**{desc_dia}:\n\n"
                        f"🕒 **Turnos disponibles:**\n{slots_str}\n\n"
                        f"¿En cuál de estos horarios deseas agendar tu cita? Puedes responder por ejemplo: *'A las {primer_slot}'*."
                    ),
                    "herramienta_usada": "consultar_disponibilidad",
                    "resultado_herramienta": disp,
                    "context": context,
                    "redirect_to_asesor": False
                }
            else:
                return {
                    "skill_response": (
                        f"El especialista **{medico_nom}** no tiene turnos libres disponibles para el día **{fecha_iso}** "
                        f"(el centro médico atiende de lunes a viernes de 08:00 a 14:00).\n\n"
                        f"¿Deseas consultar para otro día de la semana?"
                    ),
                    "herramienta_usada": "consultar_disponibilidad",
                    "resultado_herramienta": disp,
                    "context": context,
                    "redirect_to_asesor": False
                }

        fecha_hora_completa = f"{fecha_iso}T{hora_formato}:00"
        
        # Motivo: si el mensaje actual trae un motivo nuevo usarlo, si no el que estaba guardado
        motivo_cita = extraer_motivo(pregunta)
        if motivo_cita == "Consulta médica general" and pending and pending.get("motivo"):
            motivo_cita = pending["motivo"]

        res_agendar_raw = await mcp_client.invoke_tool("agendar_cita", {
            "pacienteId": user_id_num,
            "medicoId": medico_id,
            "fechaHoraInicio": fecha_hora_completa,
            "motivo": motivo_cita
        })

        res_agendada = {}
        if isinstance(res_agendar_raw, str):
            try:
                res_agendada = json.loads(res_agendar_raw)
            except Exception:
                res_agendada = {"error": True, "mensaje": res_agendar_raw}
        elif isinstance(res_agendar_raw, dict):
            res_agendada = res_agendar_raw

        is_error = False
        err_msg = ""
        if not isinstance(res_agendada, dict):
            is_error = True
            err_msg = str(res_agendar_raw)
        elif res_agendada.get("error"):
            is_error = True
            err_msg = res_agendada.get("mensaje", "Error del sistema")
        elif not res_agendada.get("codigoCita"):
            is_error = True
            err_msg = res_agendada.get("mensaje") or str(res_agendar_raw)

        if is_error:
            # En caso de error o conflicto de horario, actualizar pending_booking y mostrar turnos libres
            context["pending_booking"] = {
                "medicoId": medico_id,
                "medicoNom": medico_nom,
                "especialidad": esp_nom,
                "consultorio": consultorio,
                "fecha": fecha_iso,
                "motivo": motivo_cita
            }

            res_disp_raw = await mcp_client.invoke_tool("consultar_disponibilidad", {
                "medicoId": medico_id,
                "fecha": fecha_iso
            })
            slots_libres = "Sin turnos disponibles"
            try:
                disp = json.loads(res_disp_raw) if isinstance(res_disp_raw, str) else res_disp_raw
                turnos = disp.get("turnosDisponibles", [])
                if turnos:
                    slots_libres = ", ".join([f"`{t.get('horaInicio', '')[:5]}`" for t in turnos])
            except Exception:
                pass

            return {
                "skill_response": (
                    f"⚠️ No fue posible agendar a las {hora_formato}: {err_msg}\n\n"
                    f"🕒 **Horarios libres con {medico_nom} el {fecha_iso}:**\n{slots_libres}\n\n"
                    f"Por favor indícame uno de los horarios libres para completar tu reserva (ejemplo: *'A las 08:00'*)."
                ),
                "herramienta_usada": "agendar_cita",
                "resultado_herramienta": res_agendada,
                "context": context,
                "redirect_to_asesor": False
            }

        # Éxito: limpiar pending_booking del contexto
        context.pop("pending_booking", None)

        codigo = res_agendada.get("codigoCita", "N/A")
        medico_final = res_agendada.get("medico", medico_nom)
        esp_final = res_agendada.get("especialidad", esp_nom)
        paciente_nom = res_agendada.get("paciente", f"Paciente #{user_id_num}")

        return {
            "skill_response": (
                f"🎉 **¡Tu cita médica ha sido agendada con éxito en el sistema!**\n\n"
                f"• **Código de Cita:** `{codigo}`\n"
                f"• **Médico Especialista:** {medico_final} ({esp_final})\n"
                f"• **Consultorio:** {consultorio}\n"
                f"• **Paciente:** {paciente_nom}\n"
                f"• **Fecha y Hora:** {fecha_iso} a las {hora_formato}\n"
                f"• **Motivo registrado:** {motivo_cita}\n"
                f"• **Estado:** **CONFIRMADA**\n\n"
                f"📌 *Recuerda llegar 10 minutos antes a tu consulta. Si necesitas consultar tus citas o cancelarla en el futuro, solo pídemelo aquí mismo.*"
            ),
            "herramienta_usada": "agendar_cita",
            "resultado_herramienta": res_agendada,
            "context": context,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 3. INTENCIÓN: CONSULTAR CITAS DEL PACIENTE
    # -------------------------------------------------------------------------
    if any(k in text_lower for k in ["mis citas", "mi cita", "historial", "mis turnos", "citas activas", "citas programadas", "tengo citas"]):
        res_c_str = await mcp_client.invoke_tool("consultar_citas_paciente", {"pacienteId": user_id_num})
        try:
            citas = json.loads(res_c_str) if isinstance(res_c_str, str) else res_c_str
        except Exception:
            citas = []

        if not isinstance(citas, list) or not citas:
            return {
                "skill_response": "No tienes citas médicas activas ni pasadas registradas actualmente en tu cuenta.",
                "herramienta_usada": "consultar_citas_paciente",
                "resultado_herramienta": [],
                "redirect_to_asesor": False
            }

        badge_estados = {
            "CONFIRMADA": "🟢 CONFIRMADA",
            "PENDIENTE": "🟡 PENDIENTE",
            "ATENDIDA": "⚪ ATENDIDA",
            "CANCELADA": "🔴 CANCELADA"
        }

        citas_txt = "\n".join([
            f"• Cita `{c.get('codigoCita', c.get('id'))}` — **{c.get('nombreMedico') or c.get('medico')}** ({c.get('especialidad')})\n"
            f"  🗓️ Fecha: {formatear_fecha_hora_humana(c.get('fechaHoraInicio') or c.get('fechaHora'))} | Estado: {badge_estados.get(c.get('estado'), c.get('estado'))}\n"
            f"  Motivo: *{c.get('motivo', 'Consulta médica general')}*"
            for c in citas
        ])

        return {
            "skill_response": f"📋 **Historial de citas médicas (Paciente #{user_id_num}):**\n\n{citas_txt}\n\nSi deseas cancelar alguna de tus citas activas, solo indícame su código.",
            "herramienta_usada": "consultar_citas_paciente",
            "resultado_herramienta": citas,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 4. INTENCIÓN: CONSULTAR DISPONIBILIDAD / HORARIOS
    # -------------------------------------------------------------------------
    if any(k in text_lower for k in ["horario", "disponib", "turno", "cupo", "cuando atiende", "a que hora"]):
        res_m_str = await mcp_client.invoke_tool("buscar_medicos", {})
        try:
            medicos = json.loads(res_m_str) if isinstance(res_m_str, str) else res_m_str
        except Exception:
            medicos = []

        if not isinstance(medicos, list):
            medicos = []

        medico_elegido = buscar_medico_coincidente(pregunta, medicos) or (medicos[0] if medicos else None)

        if not medico_elegido:
            return {
                "skill_response": "No hay médicos registrados actualmente en el sistema.",
                "herramienta_usada": "consultar_disponibilidad",
                "resultado_herramienta": {},
                "redirect_to_asesor": False
            }

        medico_id = medico_elegido.get("id") or medico_elegido.get("medicoId") or 1
        medico_nom = medico_elegido.get("nombre") or medico_elegido.get("nombreCompleto") or "Dr. Especialista"
        esp_nom = medico_elegido.get("especialidad") or medico_elegido.get("nombreEspecialidad") or "General"

        fecha_iso, fecha_desc = extraer_fecha(pregunta)
        res_disp_str = await mcp_client.invoke_tool("consultar_disponibilidad", {
            "medicoId": medico_id,
            "fecha": fecha_iso
        })
        try:
            disp = json.loads(res_disp_str) if isinstance(res_disp_str, str) else res_disp_str
        except Exception:
            disp = {}

        turnos = disp.get("turnosDisponibles", []) if isinstance(disp, dict) else []
        if turnos:
            turnos_str = ", ".join([f"`{t.get('horaInicio', '')[:5]}`" for t in turnos])
        else:
            turnos_str = "Sin turnos disponibles para esta fecha (horario de atención: lunes a viernes 08:00 a 14:00)"

        desc_dia = f" ({fecha_desc})" if fecha_desc else ""
        return {
            "skill_response": (
                f"Consulté la disponibilidad para **{medico_nom}** ({esp_nom}) "
                f"para el día **{fecha_iso}**{desc_dia}:\n\n"
                f"🕒 **Horarios libres:**\n{turnos_str}\n\n"
                f"¿Deseas agendar en alguno de estos horarios? Solo escribe: *'Quiero agendar a las ...'*."
            ),
            "herramienta_usada": "consultar_disponibilidad",
            "resultado_herramienta": disp,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 5. INTENCIÓN: MÉTRICAS Y KPIS DEL DASHBOARD
    # -------------------------------------------------------------------------
    if any(k in text_lower for k in ["metrica", "kpi", "estadistica", "dashboard", "ocupacion", "reporte"]):
        res_kpi_str = await mcp_client.invoke_tool("consultar_metricas_dashboard", {})
        try:
            kpis = json.loads(res_kpi_str) if isinstance(res_kpi_str, str) else res_kpi_str
        except Exception:
            kpis = {}

        if not isinstance(kpis, dict):
            kpis = {}

        return {
            "skill_response": (
                f"📊 Métricas operativas consultadas mediante **consultar_metricas_dashboard**:\n\n"
                f"• **Total de citas registradas:** {kpis.get('totalCitas', 0)}\n"
                f"• **Citas para hoy:** {kpis.get('citasHoy', 0)}\n"
                f"• **Total médicos activos:** {kpis.get('totalMedicos', 0)}\n"
                f"• **Total pacientes registrados:** {kpis.get('totalPacientes', 0)}\n"
                f"• **Tasa de ocupación hospitalaria:** {float(kpis.get('tasaOcupacion', 0.0)):.1f}%"
            ),
            "herramienta_usada": "consultar_metricas_dashboard",
            "resultado_herramienta": kpis,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 6. INTENCIÓN: BÚSQUEDA DE MÉDICOS Y ESPECIALIDADES
    # -------------------------------------------------------------------------
    if any(k in text_lower for k in ["medico", "doctor", "especialidad", "especialistas"]):
        esp = None
        if "cardio" in text_lower: esp = "Cardiologia"
        elif "pedia" in text_lower: esp = "Pediatria"
        elif "derma" in text_lower: esp = "Dermatologia"
        elif "trauma" in text_lower: esp = "Traumatologia"
        elif "odont" in text_lower: esp = "Odontologia"
        elif "general" in text_lower: esp = "Medicina General"

        res_str = await mcp_client.invoke_tool("buscar_medicos", {"especialidad": esp} if esp else {})
        try:
            medicos = json.loads(res_str) if isinstance(res_str, str) else res_str
        except Exception:
            medicos = []

        if not isinstance(medicos, list) or not medicos:
            return {
                "skill_response": "No se encontraron médicos activos para la especialidad solicitada en este momento.",
                "herramienta_usada": "buscar_medicos",
                "resultado_herramienta": [],
                "redirect_to_asesor": False
            }

        lista_txt = "\n".join([
            f"• **{m.get('nombre') or m.get('nombreCompleto')}** — {m.get('especialidad') or m.get('nombreEspecialidad')} (Consultorio: {m.get('consultorio', 'General')}, Turnos de {m.get('duracionCitaMinutos', 30)} min)"
            for m in medicos
        ])

        return {
            "skill_response": (
                f"He consultado el catálogo mediante la herramienta MCP **buscar_medicos**:\n\n"
                f"{lista_txt}\n\n"
                f"¿Deseas consultar horarios disponibles o agendar una cita con alguno de ellos?"
            ),
            "herramienta_usada": "buscar_medicos",
            "resultado_herramienta": medicos,
            "redirect_to_asesor": False
        }

    # -------------------------------------------------------------------------
    # 7. GUÍA GENERAL Y ACCIONES DISPONIBLES (FALLBACK CONCISO)
    # -------------------------------------------------------------------------
    return {
        "skill_response": (
            "No pude procesar esa consulta en este momento, pero estoy aquí para ayudarte a buscar médicos "
            "especialistas, consultar horarios disponibles o agendar, revisar y cancelar tus citas médicas. "
            "¿Podrías indicarme con un poco más de detalle qué necesitas?"
        ),
        "redirect_to_asesor": False
    }
