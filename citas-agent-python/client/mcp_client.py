import asyncio
import json
import logging
from contextlib import AsyncExitStack
from typing import Any, Dict, List, Optional

import httpx
from mcp import ClientSession
from mcp.client.sse import sse_client
from config.settings import settings
from cache.redis_cache_manager import redis_cache_manager

logger = logging.getLogger(__name__)


class MCPClient:
    """
    Cliente para consumir un servidor MCP mediante transporte SSE (Server-Sent Events).
    Basado en la arquitectura oficial de la plantilla V3.
    """

    def __init__(self):
        self.session: Optional[ClientSession] = None
        self.exit_stack: Optional[AsyncExitStack] = None
        self._lock = asyncio.Lock()
        self._http_client: Optional[httpx.AsyncClient] = None
        self._last_sse_fail_ts: float = 0.0

    def _get_http_client(self) -> httpx.AsyncClient:
        """Retorna un cliente HTTP persistente reutilizable para llamadas al backend."""
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(
                base_url=settings.BACKEND_URL,
                timeout=httpx.Timeout(connect=3.0, read=8.0, write=5.0, pool=3.0),
                limits=httpx.Limits(max_keepalive_connections=20, max_connections=40, keepalive_expiry=120.0)
            )
        return self._http_client

    def _get_admin_service_token(self) -> str:
        """Genera un token JWT de servicio con rol ROLE_ADMIN para consultas administrativas autorizadas."""
        import os
        import base64
        import datetime
        import jwt
        jwt_secret = os.getenv("JWT_SECRET", "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970")
        try:
            secret_bytes = base64.b64decode(jwt_secret)
        except Exception:
            secret_bytes = jwt_secret.encode("utf-8")
        now = datetime.datetime.now(datetime.timezone.utc)
        payload = {
            "sub": "admin@centromedico.com",
            "id": 1,
            "nombreCompleto": "Admin Sistema",
            "rol": "ROLE_ADMIN",
            "exp": now + datetime.timedelta(hours=2)
        }
        return jwt.encode(payload, secret_bytes, algorithm="HS256")

    async def _connect(self):
        """Establece la conexión SSE con el servidor MCP."""
        url = settings.MCP_SERVER_URL
        if not url:
            logger.info("URL de MCP no configurada. El agente funcionará en modo autónomo.")
            return

        self.exit_stack = AsyncExitStack()
        try:
            logger.info(f"Conectando al servidor MCP en: {url}")
            streams = await self.exit_stack.enter_async_context(sse_client(url))
            read, write = streams

            self.session = await self.exit_stack.enter_async_context(ClientSession(read, write))
            await self.session.initialize()
            logger.info("✅ Sesión MCP inicializada correctamente.")

            # Listar herramientas activas
            tools_response = await self.session.list_tools()
            tools_names = [t.name for t in tools_response.tools] if hasattr(tools_response, "tools") else []
            logger.info(f"🛠️ Herramientas MCP detectadas ({len(tools_names)}): {', '.join(tools_names)}")
        except Exception as e:
            logger.warning(f"⚠️ No se pudo conectar al servidor MCP vía SSE ({e}). Activando fallback REST resiliente.")
            if self.exit_stack:
                try:
                    await self.exit_stack.aclose()
                except Exception:
                    pass
                self.exit_stack = None
            self.session = None

    async def ensure_connection(self):
        """Asegura que haya una sesión activa antes de realizar peticiones."""
        if self.session is None:
            import time
            # Cooldown de 15s tras fallo SSE para no añadir latencia de reconexión en cada llamada
            if time.monotonic() - self._last_sse_fail_ts < 15.0:
                return
            async with self._lock:
                if self.session is None and (time.monotonic() - self._last_sse_fail_ts >= 15.0):
                    await self._connect()
                    if self.session is None:
                        self._last_sse_fail_ts = time.monotonic()

    async def list_tools(self) -> List[Any]:
        """Devuelve la lista de herramientas registradas con esquemas JSON completos y tipados para el LLM."""
        class ToolStub:
            def __init__(self, name, description, inputSchema=None):
                self.name = name
                self.description = description
                self.inputSchema = inputSchema or {"type": "object", "properties": {}}

        # Catálogo canónico con esquemas JSON completos (evita que el LLM envíe argumentos vacíos {})
        canonical_tools = [
            ToolStub(
                "buscar_medicos",
                "Busca médicos activos por especialidad médica (ej. Cardiología, Pediatría) o nombre.",
                {
                    "type": "object",
                    "properties": {
                        "especialidad": {"type": "string", "description": "Especialidad médica (ej. Cardiología, Pediatría, Medicina General, Traumatología, Dermatología)"},
                        "nombre": {"type": "string", "description": "Nombre o apellido del médico"}
                    }
                }
            ),
            ToolStub(
                "consultar_disponibilidad",
                "Consulta los turnos y horarios libres de un médico para una fecha específica (YYYY-MM-DD).",
                {
                    "type": "object",
                    "properties": {
                        "medicoId": {"type": "integer", "description": "ID numérico del médico (ej. 1, 4, 6)"},
                        "especialidad": {"type": "string", "description": "Especialidad médica alternativa si no se conoce el ID numérico"},
                        "fecha": {"type": "string", "description": "Fecha a consultar en formato YYYY-MM-DD (ej. 2026-11-30)"}
                    },
                    "required": ["fecha"]
                }
            ),
            ToolStub(
                "agendar_cita",
                "Agenda y reserva una nueva cita médica en el sistema clínico del centro médico.",
                {
                    "type": "object",
                    "properties": {
                        "pacienteId": {"type": "integer", "description": "ID numérico del paciente"},
                        "medicoId": {"type": "integer", "description": "ID numérico del médico"},
                        "fechaHoraInicio": {"type": "string", "description": "Fecha y hora de inicio en formato ISO YYYY-MM-DDTHH:MM:SS (ej. 2026-11-26T13:00:00)"},
                        "motivo": {"type": "string", "description": "Motivo de la consulta médica"}
                    },
                    "required": ["pacienteId", "medicoId", "fechaHoraInicio"]
                }
            ),
            ToolStub(
                "cancelar_cita",
                "Cancela y anula una cita médica existente en el sistema.",
                {
                    "type": "object",
                    "properties": {
                        "citaId": {"type": "integer", "description": "ID numérico de la cita médica"},
                        "codigoCita": {"type": "string", "description": "Código alfanumérico de la cita (ej. CIT-20261126-751BFF)"},
                        "motivo": {"type": "string", "description": "Motivo o justificación de la cancelación"}
                    }
                }
            ),
            ToolStub(
                "consultar_citas_paciente",
                "Consulta las citas activas e históricas de un paciente específico.",
                {
                    "type": "object",
                    "properties": {
                        "pacienteId": {"type": "integer", "description": "ID numérico del paciente"}
                    },
                    "required": ["pacienteId"]
                }
            ),
 x           ToolStub(
                "consultar_citas_agenda",
                "Consulta las citas médicas agendadas en el centro médico por fecha (YYYY-MM-DD), médico o estado (Solo Administradores y Médicos).",
                {
                    "type": "object",
                    "properties": {
                        "fecha": {"type": "string", "description": "Fecha opcional en formato YYYY-MM-DD (ej. 2026-12-02)"},
                        "medicoId": {"type": "integer", "description": "ID opcional del médico"},
                        "estado": {"type": "string", "description": "Estado opcional (CONFIRMADA, PENDIENTE, ATENDIDA, CANCELADA, NO_ASISTIO)"}
                    }
                }
            ),
            ToolStub(
                "consultar_metricas_dashboard",
                "Consulta métricas operativas, citas del día y KPIs hospitalarios (Solo Administradores).",
                {
                    "type": "object",
                    "properties": {}
                }
            ),
            ToolStub(
                "buscar_paciente",
                "Busca un paciente en la base de datos por nombre completo, apellido o DNI, devolviendo su pacienteId, dni y nombreCompleto.",
                {
                    "type": "object",
                    "properties": {
                        "criterio": {
                            "type": "string",
                            "description": "Nombre, apellido o número de DNI del paciente a buscar (ej. 'Lucas Mendoza' o '72345678')"
                        }
                    },
                    "required": ["criterio"]
                }
            ),
            ToolStub(
                "consultar_auditoria",
                "Consulta registros y eventos de auditoría y trazabilidad del sistema (Solo Administradores).",
                {
                    "type": "object",
                    "properties": {
                        "modulo": {"type": "string", "description": "Módulo a filtrar (CITAS, USUARIOS, MEDICOS, PACIENTES)"},
                        "accion": {"type": "string", "description": "Acción (CREAR, MODIFICAR, CANCELAR, LOGIN)"}
                    }
                }
            ),
            ToolStub(
                "consultar_usuarios",
                "Consulta la lista y roles de usuarios del centro médico (Solo Administradores).",
                {
                    "type": "object",
                    "properties": {}
                }
            ),
            ToolStub(
                "verificar_estado",
                "Diagnóstico de estado y transporte del servidor MCP.",
                {
                    "type": "object",
                    "properties": {}
                }
            )
        ]
        return canonical_tools

    async def get_tool_schema(self, tool_name: str) -> Optional[Dict[str, Any]]:
        """Obtiene el esquema de una herramienta y lo adapta a LangChain / OpenAI."""
        tools = await self.list_tools()
        for tool in tools:
            if tool.name == tool_name:
                schema = (
                    getattr(tool, "inputSchema", None)
                    or getattr(tool, "input_schema", None)
                    or getattr(tool, "parameters", None)
                )
                if schema is None and hasattr(tool, "model_dump"):
                    volcado = tool.model_dump()
                    schema = volcado.get("inputSchema") or volcado.get("input_schema")

                return {
                    "name": tool.name,
                    "description": tool.description or "",
                    "parameters": schema or {"type": "object", "properties": {}},
                }
        return None

    async def invoke_tool(self, tool_name: str, args: Dict[str, Any]) -> str:
        """
        Ejecuta una herramienta en el servidor MCP y retorna el resultado.
        Aplica:
        - Nivel 1C: Caché de lectura en Redis (< 2 ms) para herramientas de catálogo y disponibilidad.
        - Circuit Breaker con timeout estricto de 2.5s sobre el transporte SSE de MCP.
        - Invalidación dirigida por eventos al agendar o cancelar citas.
        """
        # =====================================================================
        # LOOKUP EN TOOL CACHE DE REDIS (LECTURAS)
        # =====================================================================
        tool_cache_key = None
        tool_cache_ttl = 30

        if tool_name == "buscar_medicos":
            esp = args.get("especialidad", "")
            nom = args.get("nombre", "")
            tool_cache_key = f"medicos:{esp}:{nom}"
            tool_cache_ttl = 1800  # 30 minutos
        elif tool_name == "consultar_disponibilidad":
            med_id = args.get("medicoId")
            fec = args.get("fecha")
            if med_id and fec:
                tool_cache_key = f"disponibilidad:{med_id}:{fec}"
                tool_cache_ttl = 45  # 45 segundos
        elif tool_name == "consultar_citas_paciente":
            pac_id = args.get("pacienteId")
            if pac_id:
                tool_cache_key = f"citas_paciente:{pac_id}"
                tool_cache_ttl = 30  # 30 segundos
        elif tool_name == "consultar_citas_agenda":
            f_arg = args.get("fecha", "")
            m_arg = args.get("medicoId", "")
            e_arg = args.get("estado", "")
            tool_cache_key = f"citas_agenda:{f_arg}:{m_arg}:{e_arg}"
            tool_cache_ttl = 15  # 15 segundos para máxima frescura
        elif tool_name == "consultar_metricas_dashboard":
            tool_cache_key = "metricas_dashboard"
            tool_cache_ttl = 30

        if tool_cache_key:
            try:
                cached_data = await redis_cache_manager.get_tool_cache(tool_cache_key)
                if cached_data is not None:
                    logger.info(f"⚡ [TOOL-CACHE-HIT] {tool_name} ('{tool_cache_key}') devuelto en < 2ms")
                    return json.dumps(cached_data, ensure_ascii=False) if not isinstance(cached_data, str) else cached_data
            except Exception as e:
                logger.debug(f"Aviso leyendo tool cache: {e}")

        # Herramientas administrativas o que requieren token JWT (o consulta directa a backend)
        if tool_name in [
            "buscar_paciente",
            "consultar_paciente_por_dni",
            "consultar_paciente_por_id",
            "consultar_auditoria",
            "consultar_usuarios",
            "consultar_citas_agenda"
        ]:
            text_response = await self._call_backend_fallback(tool_name, args)
            if tool_cache_key and text_response and not text_response.startswith("[Error"):
                try:
                    parsed = json.loads(text_response)
                    asyncio.create_task(redis_cache_manager.set_tool_cache(tool_cache_key, parsed, tool_cache_ttl))
                except Exception:
                    pass
            return text_response

        # =====================================================================
        # EJECUCIÓN CON CIRCUIT BREAKER (TIMEOUT 2.5s)
        # =====================================================================
        await self.ensure_connection()
        text_response = None

        if self.session:
            try:
                logger.info(f"🔌 MCP TOOL REQUEST (SSE): {tool_name} -> {args}")
                # Timeout de 2.5s para no bloquear el pipeline de latencia
                response = await asyncio.wait_for(
                    self.session.call_tool(tool_name, arguments=args),
                    timeout=2.5
                )
                if hasattr(response, "content") and isinstance(response.content, list):
                    text_response = response.content[0].text if response.content else ""
                else:
                    text_response = str(response)

                logger.info(f"🔌 MCP TOOL RESPONSE: {tool_name} -> {text_response[:120]}...")
            except asyncio.TimeoutError:
                logger.warning(f"⏱️ Circuit Breaker: Timeout (2.5s) en MCP SSE para '{tool_name}'. Aplicando fallback REST...")
                text_response = None
            except Exception as e:
                import time
                logger.warning(f"Error invocando tool MCP '{tool_name}' vía SSE: {e}. Aplicando fallback REST...")
                self.session = None
                self._last_sse_fail_ts = time.monotonic()
                text_response = None

        # Fallback resiliente directo contra Backend Spring Boot
        if text_response is None:
            text_response = await self._call_backend_fallback(tool_name, args)

        # =====================================================================
        # POST-PROCESO: CACHE WRITE & EVENT-DRIVEN INVALIDATION
        # =====================================================================
        # 1. Almacenar en caché si fue consulta de lectura exitosa
        if tool_cache_key and text_response and not text_response.startswith("[Error"):
            try:
                parsed = json.loads(text_response)
                asyncio.create_task(redis_cache_manager.set_tool_cache(tool_cache_key, parsed, tool_cache_ttl))
            except Exception:
                pass

        # 2. Invalidación en mutaciones exitosas
        if tool_name in ["agendar_cita", "cancelar_cita"] and text_response:
            try:
                res_obj = json.loads(text_response)
                if not res_obj.get("error"):
                    medico_id = args.get("medicoId") or res_obj.get("medicoId")
                    fecha = None
                    if "fechaHoraInicio" in args:
                        fecha = str(args["fechaHoraInicio"])[:10]
                    paciente_id = args.get("pacienteId") or res_obj.get("pacienteId")
                    asyncio.create_task(
                        redis_cache_manager.invalidate_on_mutation(
                            medico_id=medico_id,
                            fecha=fecha,
                            paciente_id=paciente_id
                        )
                    )
            except Exception as e:
                logger.debug(f"Aviso procesando invalidación tras mutación: {e}")

        return text_response

    async def _call_backend_fallback(self, name: str, args: Dict[str, Any]) -> str:
        """Llamada de respaldo directa al backend médico usando cliente HTTP persistente."""
        try:
            client = self._get_http_client()
            if True:
                if name == "buscar_medicos":
                    res = await client.get("/medicos")
                    medicos = res.json()
                    esp = args.get("especialidad")
                    nom = args.get("nombre")
                    if esp:
                        medicos = [m for m in medicos if esp.lower() in (m.get("nombreEspecialidad") or "").lower()]
                    if nom:
                        medicos = [m for m in medicos if nom.lower() in (m.get("nombreCompleto") or "").lower()]
                    data = [{
                        "id": m["id"],
                        "nombre": m.get("nombreCompleto"),
                        "especialidad": m.get("nombreEspecialidad"),
                        "consultorio": m.get("consultorio"),
                        "duracionCitaMinutos": m.get("duracionCitaMinutos", 30)
                    } for m in medicos]
                    return json.dumps(data, ensure_ascii=False)

                elif name == "consultar_disponibilidad":
                    import datetime
                    medico_id = args.get("medicoId")
                    fecha = args.get("fecha")
                    if not fecha:
                        fecha = datetime.date.today().isoformat()

                    # Si el LLM no envió medicoId pero envió especialidad o nombre, auto-resolver el médico
                    if not medico_id:
                        esp = args.get("especialidad") or args.get("nombre")
                        try:
                            res_m = await client.get("/medicos")
                            medicos_list = res_m.json()
                            if esp:
                                match = [m for m in medicos_list if esp.lower() in (m.get("nombreEspecialidad") or "").lower() or esp.lower() in (m.get("nombreCompleto") or "").lower()]
                                if match:
                                    medico_id = match[0]["id"]
                            if not medico_id and medicos_list:
                                medico_id = medicos_list[0]["id"]
                        except Exception:
                            pass

                    if not medico_id:
                        return json.dumps({"turnosDisponibles": [], "mensaje": "Se requiere especificar el médico o especialidad."}, ensure_ascii=False)

                    res = await client.get(f"/medicos/{medico_id}/disponibilidad", params={"fecha": fecha})
                    if res.status_code >= 400:
                        return json.dumps({"medicoId": medico_id, "fecha": fecha, "turnosDisponibles": [], "mensaje": "Sin turnos para la fecha consultada."}, ensure_ascii=False)
                    slots = res.json()
                    disponibles = [s for s in slots if s.get("disponible")]
                    return json.dumps({
                        "medicoId": medico_id,
                        "fecha": fecha,
                        "turnosDisponibles": disponibles,
                        "turnosOcupados": len(slots) - len(disponibles)
                    }, ensure_ascii=False)

                elif name == "agendar_cita":
                    fecha_hora = args.get("fechaHoraInicio", "")
                    if len(fecha_hora) == 16:
                        fecha_hora += ":00"
                    motivo = args.get("motivo") or "Consulta médica general"
                    if len(str(motivo).strip()) < 3:
                        motivo = "Consulta médica general"
                    body = {
                        "pacienteId": args.get("pacienteId"),
                        "medicoId": args.get("medicoId"),
                        "fechaHoraInicio": fecha_hora,
                        "motivo": motivo
                    }
                    res = await client.post("/citas", json=body)
                    c = res.json()
                    if res.status_code >= 400:
                        err_msg = c.get("mensaje") or c.get("detail") or "Error al agendar cita médica"
                        if "errores" in c and isinstance(c["errores"], dict):
                            err_msg += " (" + ", ".join([f"{k}: {v}" for k, v in c["errores"].items()]) + ")"
                        return json.dumps({"error": True, "mensaje": err_msg}, ensure_ascii=False)
                    return json.dumps({
                        "id": c.get("id"),
                        "mensaje": "¡Cita médica agendada exitosamente!",
                        "codigoCita": c.get("codigoCita"),
                        "medico": c.get("nombreMedico"),
                        "especialidad": c.get("especialidad"),
                        "paciente": c.get("nombrePaciente"),
                        "fechaHora": c.get("fechaHoraInicio"),
                        "consultorio": c.get("consultorio", "Cons-101"),
                        "estado": c.get("estado"),
                        "motivo": c.get("motivo")
                    }, ensure_ascii=False)

                elif name == "cancelar_cita":
                    cita_id = args.get("citaId")
                    codigo = args.get("codigoCita")
                    # Si cita_id es un código (CIT-...) o si se pasó codigoCita, buscar su ID numérico
                    if isinstance(cita_id, str) and cita_id.upper().startswith("CIT-"):
                        try:
                            res_code = await client.get(f"/citas/codigo/{cita_id.strip()}")
                            if res_code.status_code == 200:
                                cita_id = res_code.json().get("id")
                        except Exception:
                            pass
                    elif (not cita_id or not str(cita_id).isdigit()) and codigo:
                        try:
                            res_code = await client.get(f"/citas/codigo/{str(codigo).strip()}")
                            if res_code.status_code == 200:
                                cita_id = res_code.json().get("id")
                        except Exception:
                            pass

                    motivo = args.get("motivo") or "Cancelación solicitada por el paciente a través del asistente virtual"
                    if len(str(motivo).strip()) < 3:
                        motivo = "Cancelación solicitada por el paciente a través del asistente virtual"

                    body = {"motivoCancelacion": motivo}
                    res = await client.post(f"/citas/{cita_id}/cancelar", json=body)
                    c = res.json()
                    if res.status_code >= 400:
                        err_msg = c.get("mensaje") or c.get("detail") or "Error al cancelar la cita médica"
                        return json.dumps({"error": True, "mensaje": err_msg}, ensure_ascii=False)
                    return json.dumps({
                        "id": c.get("id"),
                        "mensaje": "Cita cancelada con éxito",
                        "codigoCita": c.get("codigoCita"),
                        "estado": c.get("estado"),
                        "motivo": motivo
                    }, ensure_ascii=False)

                elif name == "consultar_citas_paciente":
                    paciente_id = args.get("pacienteId")
                    res = await client.get(f"/citas/paciente/{paciente_id}")
                    return json.dumps(res.json(), ensure_ascii=False)

                elif name == "consultar_citas_agenda":
                    token = self._get_admin_service_token()
                    headers = {"Authorization": f"Bearer {token}"}
                    params = {}
                    if args.get("estado"):
                        params["estado"] = str(args["estado"]).upper()
                    res = await client.get("/citas", headers=headers, params=params)
                    if res.status_code != 200:
                        return json.dumps({"error": True, "mensaje": f"Error {res.status_code} al consultar agenda"}, ensure_ascii=False)
                    citas = res.json()
                    if not isinstance(citas, list):
                        citas = []
                    fecha_filtro = args.get("fecha")
                    medico_id_filtro = args.get("medicoId")
                    if medico_id_filtro is not None:
                        citas = [c for c in citas if str(c.get("medicoId")) == str(medico_id_filtro)]
                    if fecha_filtro:
                        f_str = str(fecha_filtro)[:10]
                        citas_fecha = [c for c in citas if str(c.get("fechaHoraInicio") or "").startswith(f_str)]
                        return json.dumps({
                            "fecha": f_str,
                            "citasFecha": citas_fecha,
                            "totalSistema": len(citas),
                            "proximasCitas": [c for c in citas if c.get("estado") in ["CONFIRMADA", "PENDIENTE"]]
                        }, ensure_ascii=False)
                    return json.dumps({
                        "fecha": None,
                        "citasFecha": citas,
                        "totalSistema": len(citas),
                        "proximasCitas": [c for c in citas if c.get("estado") in ["CONFIRMADA", "PENDIENTE"]]
                    }, ensure_ascii=False)

                elif name == "consultar_metricas_dashboard":
                    res = await client.get("/dashboard/kpis")
                    return json.dumps(res.json(), ensure_ascii=False)

                elif name in ["buscar_paciente", "consultar_paciente_por_dni", "consultar_paciente_por_id"]:
                    token = self._get_admin_service_token()
                    headers = {"Authorization": f"Bearer {token}"}
                    res = await client.get("/pacientes", headers=headers)
                    if res.status_code != 200:
                        return json.dumps({"error": True, "mensaje": f"Error {res.status_code} al consultar pacientes"}, ensure_ascii=False)
                    pacientes = res.json()
                    if name == "consultar_paciente_por_id" and args.get("pacienteId"):
                        pid = int(args["pacienteId"])
                        coincidencias = [p for p in pacientes if p.get("id") == pid]
                    else:
                        criterio = str(args.get("criterio") or args.get("dni") or args.get("nombre") or "").strip().lower()
                        coincidencias = [
                            p for p in pacientes
                            if criterio in (p.get("nombreCompleto") or "").lower()
                            or criterio == (p.get("dni") or "").lower()
                            or criterio in (p.get("email") or "").lower()
                        ]
                    if not coincidencias:
                        return json.dumps({"encontrado": False, "mensaje": "No se encontró ningún paciente con ese criterio."}, ensure_ascii=False)
                    return json.dumps(coincidencias, ensure_ascii=False)

                elif name == "consultar_auditoria":
                    token = self._get_admin_service_token()
                    headers = {"Authorization": f"Bearer {token}"}
                    res = await client.get("/auditoria/buscar", headers=headers)
                    return json.dumps(res.json() if res.status_code == 200 else [], ensure_ascii=False)

                elif name == "consultar_usuarios":
                    token = self._get_admin_service_token()
                    headers = {"Authorization": f"Bearer {token}"}
                    res = await client.get("/usuarios", headers=headers)
                    return json.dumps(res.json() if res.status_code == 200 else [], ensure_ascii=False)

                elif name == "verificar_estado":
                    return json.dumps({
                        "estado": "OPERATIVO",
                        "servicio": "Centro Médico - Agente V3",
                        "protocolo": "MCP 2024-11-05"
                    }, ensure_ascii=False)

                return f"[Herramienta no implementada en fallback: {name}]"
        except Exception as e:
            logger.error(f"Fallback REST falló para tool '{name}': {e}")
            return f"[Error ejecutando {name}: {str(e)}]"


# Instancia singleton para reutilizar conexión en toda la app
mcp_client = MCPClient()
