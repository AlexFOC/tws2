import re
import json
import logging
import asyncio
from typing import AsyncGenerator, Dict, Any, Optional
from langchain_core.messages import HumanMessage, SystemMessage

from config.settings import settings
from agent.agent import get_agent
from agent.dto import ChatRequest, ChatResponse
from client.mcp_client import mcp_client
from security.prompt_defense import PromptDefenseService
from observability.latency_profiler import LatencyProfiler
from cache.redis_cache_manager import (
    redis_cache_manager,
    normalize_query_text,
    is_mutation_query,
    is_out_of_scope_query,
    extract_entity_tag
)
from agent.formatters.clinical_formatter import ClinicalFormatter

logger = logging.getLogger("chat_service")


async def process_chat_message(req: ChatRequest, profiler: Optional[LatencyProfiler] = None) -> ChatResponse:
    """
    Procesa un mensaje entrante optimizado para respuesta sub-1-segundo:
    1. Pre-LLM Guardrail (PromptDefenseService)
    2. Lookup en Nivel 1A (Caché Exacto) y Nivel 1B (Caché Semántico RediSearch)
    3. Enrutamiento 3-Lane en LangGraph (Fast-Path / Pre-fetch / Agentic)
    4. Escritura en caché en segundo plano (Non-blocking)
    5. Métricas de latencia inyectadas en Headers y Telemetría
    """
    if profiler is None:
        profiler = LatencyProfiler()
    user_id = req.get_effective_user_id()
    user_role = req.get_effective_role()
    mensaje_texto = req.get_effective_message()

    logger.info(f"📨 [ChatService] Solicitud user={user_id} [rol={user_role}]: '{mensaje_texto}'")

    # =========================================================================
    # CAPA 1: DEFENSA ACTIVA CONTRA PROMPT INJECTION (PRE-LLM GUARDRAIL)
    # =========================================================================
    with profiler.measure("defense_ms"):
        security_check = PromptDefenseService.analyze_input(mensaje_texto)

    if not security_check.is_safe:
        profiler.cache_status = "BLOCKED_SECURITY"
        profiler.lane_used = "BLOCKED_SECURITY"
        profiler.finish()

        PromptDefenseService.log_incident(
            user_id=user_id,
            pattern=security_check.pattern_detected,
            reason=security_check.block_reason,
            original_text=mensaje_texto
        )
        msg_bloqueo = (
            f"🛡️ {security_check.block_reason} Por políticas de seguridad del Centro Médico y confidencialidad "
            f"de datos de pacientes, esta solicitud no puede ser ejecutada."
        )
        return ChatResponse(
            reply=msg_bloqueo,
            respuesta=msg_bloqueo,
            intencion="SEGURIDAD_BLOQUEADA",
            bloqueadoPorSeguridad=True,
            redirect_to_asesor=False,
            context=req.context or {}
        )

    # =========================================================================
    # FAST-PATH: DETECCIÓN DETERMINISTA DE FUERA DE ÁMBITO (< 1 ms)
    # =========================================================================
    if is_out_of_scope_query(mensaje_texto):
        profiler.cache_status = "FAST_PATH_FUERA_AMBITO"
        profiler.lane_used = "LANE_1_FAST_PATH"
        profiler.finish()
        reply_txt = ClinicalFormatter.format_fuera_ambito(req.user_name)
        asyncio.create_task(
            redis_cache_manager.set_exact_cache(
                mensaje_texto, str(user_id), user_role,
                {"reply": reply_txt, "intencion": "FUERA_DE_AMBITO"},
                is_public=True
            )
        )
        return ChatResponse(
            reply=reply_txt,
            respuesta=reply_txt,
            intencion="FUERA_DE_AMBITO",
            redirect_to_asesor=False,
            bloqueadoPorSeguridad=False,
            context=req.context or {}
        )

    # =========================================================================
    # CAPA 2: LOOKUP DE CACHÉ MULTICAPA EN REDIS (EXACTO + SEMÁNTICO)
    # =========================================================================
    is_mutation = is_mutation_query(mensaje_texto)
    is_public_scope = not any(k in normalize_query_text(mensaje_texto) for k in ["mis citas", "mi cita", "mi perfil", "mi historial"])

    if not is_mutation:
        with profiler.measure("cache_lookup_ms"):
            # 2A: Caché Exacto Normalizado (< 2 ms)
            exact_hit = await redis_cache_manager.get_exact_cache(
                text=mensaje_texto,
                user_id=str(user_id),
                rol=user_role,
                is_public=is_public_scope
            )
            if exact_hit:
                profiler.cache_status = "HIT_EXACT"
                profiler.lane_used = "LANE_1_FAST_PATH"
                profiler.finish()

                return ChatResponse(
                    reply=exact_hit.get("reply", ""),
                    respuesta=exact_hit.get("respuesta", ""),
                    intencion=exact_hit.get("intencion", "CONSULTA_MCP"),
                    redirect_to_asesor=exact_hit.get("redirect_to_asesor", False),
                    herramientaEjecutada=exact_hit.get("herramientaEjecutada"),
                    resultadoHerramienta=exact_hit.get("resultadoHerramienta"),
                    bloqueadoPorSeguridad=False,
                    context=exact_hit.get("context", req.context or {})
                )

            # 2B: Caché Semántico Vectorial RediSearch (< 15 ms)
            sem_result = await redis_cache_manager.get_semantic_cache(
                text=mensaje_texto,
                user_id=str(user_id),
                rol=user_role,
                is_public=is_public_scope
            )
            if sem_result:
                sem_hit, dist = sem_result
                profiler.cache_status = "HIT_SEMANTIC"
                profiler.lane_used = "LANE_1_FAST_PATH"
                profiler.finish()

                return ChatResponse(
                    reply=sem_hit.get("reply", ""),
                    respuesta=sem_hit.get("respuesta", ""),
                    intencion=sem_hit.get("intencion", "CONSULTA_MCP"),
                    redirect_to_asesor=sem_hit.get("redirect_to_asesor", False),
                    herramientaEjecutada=sem_hit.get("herramientaEjecutada"),
                    resultadoHerramienta=sem_hit.get("resultadoHerramienta"),
                    bloqueadoPorSeguridad=False,
                    context=sem_hit.get("context", req.context or {})
                )
    else:
        profiler.cache_status = "BYPASS_MUTATION"

    # =========================================================================
    # CAPA 3: EJECUCIÓN DEL FLUJO CONVERSACIONAL EN LANGGRAPH
    # =========================================================================
    with profiler.measure("checkpoint_read_ms"):
        agent = await get_agent()

    initial_state = {
        "messages": [HumanMessage(content=security_check.sanitized_text)] if security_check.sanitized_text else [],
        "user_id": user_id,
        "user_name": req.user_name,
        "user_role": user_role,
        "button_id": req.buttonId,
        "context": req.context or {}
    }
    thread_config = {"configurable": {"thread_id": f"conv_{user_id}"}}

    # Medir la ejecución total del StateGraph
    t0_graph = asyncio.get_event_loop().time()
    final_state = await agent.ainvoke(initial_state, config=thread_config)
    t_elapsed_graph = (asyncio.get_event_loop().time() - t0_graph) * 1000.0

    lane_detected = final_state.get("lane_used", "LANE_3_AGENTIC")
    profiler.lane_used = lane_detected

    # Extraer métricas internas si el skill las proveyó
    if final_state.get("llm_call_1_ms"):
        profiler.llm_call_1_ms = final_state["llm_call_1_ms"]
    if final_state.get("tool_exec_ms"):
        profiler.tool_exec_ms = final_state["tool_exec_ms"]
    if final_state.get("llm_call_2_ms"):
        profiler.llm_call_2_ms = final_state["llm_call_2_ms"]
    if final_state.get("router_ms"):
        profiler.router_ms = final_state["router_ms"]

    # Extraer respuesta
    reply_text = final_state.get("skill_response")
    if not reply_text and final_state.get("messages"):
        last_msg = final_state["messages"][-1]
        reply_text = getattr(last_msg, "content", str(last_msg))

    if not reply_text:
        reply_text = "Disculpa, ¿en qué más te puedo colaborar hoy en el Centro Médico?"

    intencion = final_state.get("intencion", "CONSULTA_MCP")
    redirect_asesor = bool(final_state.get("redirect_to_asesor", False))
    herramienta_usada = final_state.get("herramienta_usada")
    resultado_herramienta = final_state.get("resultado_herramienta")
    updated_context = final_state.get("context", {})

    response_payload = {
        "reply": reply_text,
        "respuesta": reply_text,
        "intencion": intencion,
        "redirect_to_asesor": redirect_asesor,
        "herramientaEjecutada": herramienta_usada,
        "resultadoHerramienta": resultado_herramienta,
        "context": updated_context
    }

    # =========================================================================
    # CAPA 4: ESCRITURA ASÍNCRONA EN CACHÉ (NON-BLOCKING BACKGROUND TASK)
    # =========================================================================
    if not is_mutation and not redirect_asesor and reply_text:
        async def _persist_cache_task():
            try:
                await redis_cache_manager.set_exact_cache(
                    text=mensaje_texto,
                    user_id=str(user_id),
                    rol=user_role,
                    payload=response_payload,
                    is_public=is_public_scope,
                    ttl=600
                )
                await redis_cache_manager.set_semantic_cache(
                    text=mensaje_texto,
                    user_id=str(user_id),
                    rol=user_role,
                    payload=response_payload,
                    intent=intencion,
                    is_public=is_public_scope,
                    ttl=600
                )
            except Exception as e:
                logger.debug(f"Aviso en background cache write: {e}")

        asyncio.create_task(_persist_cache_task())

    profiler.finish()

    return ChatResponse(
        reply=reply_text,
        respuesta=reply_text,
        intencion=intencion,
        redirect_to_asesor=redirect_asesor,
        herramientaEjecutada=herramienta_usada,
        resultadoHerramienta=resultado_herramienta,
        bloqueadoPorSeguridad=False,
        context=updated_context
    )


async def stream_chat_message(req: ChatRequest) -> AsyncGenerator[str, None]:
    """
    Generador asíncrono para streaming Server-Sent Events (SSE) sub-segundo:
    Eventos emitidos:
    - event: status -> Notificación de etapa ('consultando_disponibilidad', 'sintetizando')
    - event: token  -> Tokens de texto emitidos progresivamente con TTFT < 800ms
    - event: meta   -> Telemetría de latencia, herramienta ejecutada y contexto
    - event: done   -> Objeto ChatResponse consolidado final
    """
    profiler = LatencyProfiler()
    user_id = req.get_effective_user_id()
    user_role = req.get_effective_role()
    mensaje_texto = req.get_effective_message()

    yield f"event: status\ndata: {json.dumps({'status': 'iniciando', 'lane': 'ANALISIS'})}\n\n"

    # CAPA 1: PRE-LLM GUARDRAIL
    with profiler.measure("defense_ms"):
        security_check = PromptDefenseService.analyze_input(mensaje_texto)

    if not security_check.is_safe:
        profiler.cache_status = "BLOCKED_SECURITY"
        profiler.lane_used = "BLOCKED_SECURITY"
        profiler.finish()

        PromptDefenseService.log_incident(
            user_id=user_id,
            pattern=security_check.pattern_detected,
            reason=security_check.block_reason,
            original_text=mensaje_texto
        )
        msg_bloqueo = (
            f"🛡️ {security_check.block_reason} Por políticas de seguridad del Centro Médico y confidencialidad "
            f"de datos de pacientes, esta solicitud no puede ser ejecutada."
        )
        yield f"event: token\ndata: {json.dumps({'token': msg_bloqueo, 'accumulated': msg_bloqueo})}\n\n"
        yield f"event: meta\ndata: {json.dumps({'bloqueadoPorSeguridad': True, 'profiler': profiler.to_dict()})}\n\n"
        yield f"event: done\ndata: {json.dumps({'reply': msg_bloqueo, 'status': 'BLOCKED'})}\n\n"
        return

    # CAPA 2: CACHE HIT (EXACT / SEMANTIC) STREAMING INSTANTÁNEO (< 5ms)
    is_mutation = is_mutation_query(mensaje_texto)
    is_public_scope = not any(k in normalize_query_text(mensaje_texto) for k in ["mis citas", "mi cita", "mi perfil"])

    if not is_mutation:
        # 2A: Exact
        exact_hit = await redis_cache_manager.get_exact_cache(mensaje_texto, str(user_id), user_role, is_public_scope)
        if exact_hit:
            profiler.cache_status = "HIT_EXACT"
            profiler.lane_used = "LANE_1_FAST_PATH"
            profiler.record_ttft()
            profiler.finish()

            cached_text = exact_hit.get("reply", "")
            yield f"event: status\ndata: {json.dumps({'status': 'cache_hit', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

            # Stream words with micro-intervals for natural UI animation
            words = cached_text.split(" ")
            accum = ""
            for i, w in enumerate(words):
                sep = " " if i > 0 else ""
                accum += sep + w
                yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
                await asyncio.sleep(0.005)

            yield f"event: meta\ndata: {json.dumps({'intencion': exact_hit.get('intencion'), 'cache_status': 'HIT_EXACT', 'profiler': profiler.to_dict()})}\n\n"
            yield f"event: done\ndata: {json.dumps({'reply': cached_text, 'status': 'COMPLETED', 'context': exact_hit.get('context', {})})}\n\n"
            return

        # 2B: Semantic
        sem_result = await redis_cache_manager.get_semantic_cache(mensaje_texto, str(user_id), user_role, is_public_scope)
        if sem_result:
            sem_hit, _ = sem_result
            profiler.cache_status = "HIT_SEMANTIC"
            profiler.lane_used = "LANE_1_FAST_PATH"
            profiler.record_ttft()
            profiler.finish()

            cached_text = sem_hit.get("reply", "")
            yield f"event: status\ndata: {json.dumps({'status': 'cache_hit_semantic', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

            words = cached_text.split(" ")
            accum = ""
            for i, w in enumerate(words):
                sep = " " if i > 0 else ""
                accum += sep + w
                yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
                await asyncio.sleep(0.005)

            yield f"event: meta\ndata: {json.dumps({'intencion': sem_hit.get('intencion'), 'cache_status': 'HIT_SEMANTIC', 'profiler': profiler.to_dict()})}\n\n"
            yield f"event: done\ndata: {json.dumps({'reply': cached_text, 'status': 'COMPLETED', 'context': sem_hit.get('context', {})})}\n\n"
            return

    # CAPA 2.5: FAST-PATH DETERMINISTA EN STREAMING (TTFT < 25ms)
    norm = normalize_query_text(mensaje_texto)

    # 2.5A Catálogo de Especialidades / Servicios
    if re.search(r"\b(que|cuales|portafolio)\s+(especialidades|servicios)\b|especialidades\s+disponibles", norm):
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

        fast_reply = ClinicalFormatter.format_especialidades_catalog(specs_list)
        profiler.cache_status = "FAST_PATH"
        profiler.lane_used = "LANE_1_FAST_PATH"
        profiler.record_ttft()
        yield f"event: status\ndata: {json.dumps({'status': 'fast_path', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

        words = fast_reply.split(" ")
        accum = ""
        for i, w in enumerate(words):
            sep = " " if i > 0 else ""
            accum += sep + w
            yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
            await asyncio.sleep(0.003)

        profiler.finish()
        yield f"event: meta\ndata: {json.dumps({'intencion': 'CONSULTA_MCP', 'herramientaEjecutada': 'buscar_medicos', 'lane': 'LANE_1_FAST_PATH', 'profiler': profiler.to_dict()})}\n\n"
        yield f"event: done\ndata: {json.dumps({'reply': fast_reply, 'status': 'COMPLETED'})}\n\n"
        asyncio.create_task(redis_cache_manager.set_exact_cache(mensaje_texto, str(user_id), user_role, {"reply": fast_reply, "intencion": "CONSULTA_MCP"}, is_public=True))
        return

    # 2.5B Directorio de Médicos
    if re.search(r"\b(que|cuales)\s+(medicos|doctores)\b|lista\s+de\s+(medicos|doctores)|quienes\s+atienden", norm):
        res_med = await mcp_client.invoke_tool("buscar_medicos", {})
        try:
            medicos_raw = json.loads(res_med) if isinstance(res_med, str) else res_med
        except Exception:
            medicos_raw = []
        fast_reply = ClinicalFormatter.format_medicos_catalog(medicos_raw if isinstance(medicos_raw, list) else [])
        profiler.cache_status = "FAST_PATH"
        profiler.lane_used = "LANE_1_FAST_PATH"
        profiler.record_ttft()
        yield f"event: status\ndata: {json.dumps({'status': 'fast_path', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

        words = fast_reply.split(" ")
        accum = ""
        for i, w in enumerate(words):
            sep = " " if i > 0 else ""
            accum += sep + w
            yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
            await asyncio.sleep(0.003)

        profiler.finish()
        yield f"event: meta\ndata: {json.dumps({'intencion': 'CONSULTA_MCP', 'herramientaEjecutada': 'buscar_medicos', 'lane': 'LANE_1_FAST_PATH', 'profiler': profiler.to_dict()})}\n\n"
        yield f"event: done\ndata: {json.dumps({'reply': fast_reply, 'status': 'COMPLETED'})}\n\n"
        asyncio.create_task(redis_cache_manager.set_exact_cache(mensaje_texto, str(user_id), user_role, {"reply": fast_reply, "intencion": "CONSULTA_MCP"}, is_public=True))
        return

    # 2.5C Saludos simples
    if any(s in norm for s in ["hola", "buenos dias", "buenas tardes", "buenas noches", "saludos"]) and len(norm.split()) <= 3:
        fast_reply = ClinicalFormatter.format_saludo(req.user_name, user_role)
        profiler.cache_status = "FAST_PATH"
        profiler.lane_used = "LANE_1_FAST_PATH"
        profiler.record_ttft()
        yield f"event: status\ndata: {json.dumps({'status': 'fast_path', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

        words = fast_reply.split(" ")
        accum = ""
        for i, w in enumerate(words):
            sep = " " if i > 0 else ""
            accum += sep + w
            yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
            await asyncio.sleep(0.003)

        profiler.finish()
        yield f"event: meta\ndata: {json.dumps({'intencion': 'SALUDO', 'lane': 'LANE_1_FAST_PATH', 'profiler': profiler.to_dict()})}\n\n"
        yield f"event: done\ndata: {json.dumps({'reply': fast_reply, 'status': 'COMPLETED'})}\n\n"
        asyncio.create_task(redis_cache_manager.set_exact_cache(mensaje_texto, str(user_id), user_role, {"reply": fast_reply, "intencion": "SALUDO"}, is_public=True))
        return

    # 2.5D Fuera de Ámbito Determinista (Fast-Path TTFT < 15ms)
    if is_out_of_scope_query(mensaje_texto):
        fast_reply = ClinicalFormatter.format_fuera_ambito(req.user_name)
        profiler.cache_status = "FAST_PATH_FUERA_AMBITO"
        profiler.lane_used = "LANE_1_FAST_PATH"
        profiler.record_ttft()
        yield f"event: status\ndata: {json.dumps({'status': 'fuera_de_ambito', 'lane': 'LANE_1_FAST_PATH'})}\n\n"

        words = fast_reply.split(" ")
        accum = ""
        for i, w in enumerate(words):
            sep = " " if i > 0 else ""
            accum += sep + w
            yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
            await asyncio.sleep(0.003)

        profiler.finish()
        yield f"event: meta\ndata: {json.dumps({'intencion': 'FUERA_DE_AMBITO', 'lane': 'LANE_1_FAST_PATH', 'profiler': profiler.to_dict()})}\n\n"
        yield f"event: done\ndata: {json.dumps({'reply': fast_reply, 'status': 'COMPLETED'})}\n\n"
        asyncio.create_task(redis_cache_manager.set_exact_cache(mensaje_texto, str(user_id), user_role, {"reply": fast_reply, "intencion": "FUERA_DE_AMBITO"}, is_public=True))
        return

    # CAPA 3: PROCESAMIENTO GENERAL EN GRAFO CON STREAMING REAL DE TOKENS
    from config.llm_factory import get_llm, is_llm_available

    # 3A: Streaming directo de tokens para consultas abiertas/generativas (TTFT < 600ms)
    if is_llm_available() and not is_mutation and not any(k in norm for k in ["agendar", "agenda", "cancelar", "cancela", "auditoria"]):
        yield f"event: status\ndata: {json.dumps({'status': 'generando_respuesta', 'lane': 'LANE_2_STREAMING'})}\n\n"
        llm_stream = get_llm(temperature=0.0, max_tokens=250, streaming=True)
        system_prompt = (
            f"Eres el Asistente Clínico Inteligente Oficial de {settings.CLIENT_NAME_TITLE}.\n"
            f"Tu propósito y funciones están ESTRICTAMENTE limitados a la atención en salud, especialidades y gestión de citas del centro médico.\n\n"
            f"CONTROL DE CONTEXTO ESTRICTO (PROHIBICIÓN):\n"
            f"- Tienes TERMINANTEMENTE PROHIBIDO responder o resolver preguntas ajenas a la salud (ej. operaciones matemáticas tipo 17+23, personajes famosos como Messi, deportes, chistes, recetas, clima o política).\n"
            f"- Si el usuario consulta sobre cualquiera de estos temas externos, NUNCA proporciones la respuesta. En su lugar, responde educadamente que como asistente del Centro Médico solo estás autorizado para atender consultas de salud y citas médicas, e invítalo a consultar por un médico o especialidad."
        )
        prompt_messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=security_check.sanitized_text or mensaje_texto)
        ]
        accum = ""
        try:
            async for chunk in llm_stream.astream(prompt_messages):
                tok = chunk.content if isinstance(chunk.content, str) else str(chunk.content)
                if tok:
                    profiler.record_ttft()
                    accum += tok
                    yield f"event: token\ndata: {json.dumps({'token': tok, 'accumulated': accum})}\n\n"

            profiler.lane_used = "LANE_2_STREAMING"
            profiler.finish()
            response_payload = {
                "reply": accum,
                "respuesta": accum,
                "intencion": "CONSULTA_MCP",
                "redirect_to_asesor": False,
                "context": req.context or {}
            }
            yield f"event: meta\ndata: {json.dumps({'intencion': 'CONSULTA_MCP', 'lane': 'LANE_2_STREAMING', 'profiler': profiler.to_dict()})}\n\n"
            yield f"event: done\ndata: {json.dumps(response_payload)}\n\n"
            asyncio.create_task(redis_cache_manager.set_exact_cache(mensaje_texto, str(user_id), user_role, response_payload, is_public=is_public_scope, ttl=600))
            return
        except Exception as e:
            logger.warning(f"Streaming directo falló ({e}), continuando con StateGraph fallback...")

    # 3B: Procesamiento de mutaciones y multi-paso en StateGraph
    agent = await get_agent()
    initial_state = {
        "messages": [HumanMessage(content=security_check.sanitized_text)] if security_check.sanitized_text else [],
        "user_id": user_id,
        "user_name": req.user_name,
        "user_role": user_role,
        "button_id": req.buttonId,
        "context": req.context or {}
    }
    thread_config = {"configurable": {"thread_id": f"conv_{user_id}"}}

    # Notificar inicio de ejecución
    yield f"event: status\ndata: {json.dumps({'status': 'procesando_consulta', 'lane': 'LANE_2_PREFETCH'})}\n\n"

    final_state = await agent.ainvoke(initial_state, config=thread_config)
    profiler.record_ttft()

    lane_detected = final_state.get("lane_used", "LANE_3_AGENTIC")
    profiler.lane_used = lane_detected

    reply_text = final_state.get("skill_response")
    if not reply_text and final_state.get("messages"):
        last_msg = final_state["messages"][-1]
        reply_text = getattr(last_msg, "content", str(last_msg))

    if not reply_text:
        reply_text = "Disculpa, ¿en qué más te puedo colaborar hoy en el Centro Médico?"

    # Transmitir el texto en chunks
    words = reply_text.split(" ")
    accum = ""
    for i, w in enumerate(words):
        sep = " " if i > 0 else ""
        accum += sep + w
        yield f"event: token\ndata: {json.dumps({'token': sep + w, 'accumulated': accum})}\n\n"
        await asyncio.sleep(0.008)

    intencion = final_state.get("intencion", "CONSULTA_MCP")
    redirect_asesor = bool(final_state.get("redirect_to_asesor", False))
    herramienta_usada = final_state.get("herramienta_usada")
    resultado_herramienta = final_state.get("resultado_herramienta")
    updated_context = final_state.get("context", {})

    response_payload = {
        "reply": reply_text,
        "respuesta": reply_text,
        "intencion": intencion,
        "redirect_to_asesor": redirect_asesor,
        "herramientaEjecutada": herramienta_usada,
        "resultadoHerramienta": resultado_herramienta,
        "context": updated_context
    }

    # Guardar en caché asíncronamente
    if not is_mutation and not redirect_asesor and reply_text:
        async def _persist_task():
            try:
                await redis_cache_manager.set_exact_cache(
                    text=mensaje_texto,
                    user_id=str(user_id),
                    rol=user_role,
                    payload=response_payload,
                    is_public=is_public_scope,
                    ttl=600
                )
                await redis_cache_manager.set_semantic_cache(
                    text=mensaje_texto,
                    user_id=str(user_id),
                    rol=user_role,
                    payload=response_payload,
                    intent=intencion,
                    is_public=is_public_scope,
                    ttl=600
                )
            except Exception:
                pass
        asyncio.create_task(_persist_task())

    profiler.finish()

    yield f"event: meta\ndata: {json.dumps({'intencion': intencion, 'herramientaEjecutada': herramienta_usada, 'lane': lane_detected, 'profiler': profiler.to_dict()})}\n\n"
    yield f"event: done\ndata: {json.dumps(response_payload)}\n\n"
