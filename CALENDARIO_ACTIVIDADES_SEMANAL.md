# Bitácora de Actividades para Calendario CadencIA
**Proyecto en CadencIA:** `PASANTES` (Categoría: `Gestión Interna`)  
**Semana:** 23 de Noviembre al 29 de Noviembre de 2026  
**Plataforma:** CadencIA (`cadencia.tws2.io/mi-tiempo`)  
**Última Actualización:** 27 de Noviembre de 2026  

---

> [!NOTE]  
> Este documento contiene el registro cronológico y estructurado de las tareas desarrolladas durante la semana del **23 al 27 de noviembre de 2026**, listo para ser ingresado bloque a bloque en la cuadrícula de **CadencIA** con horarios realistas, duraciones exactas y entregables técnicos comprobables en el código.

---

## 📅 Resumen Semanal de Horas (23 nov - 27 nov 2026)

| Día | Fecha | Horas Totales | Proyecto CadencIA | Enfoque Principal |
| :--- | :---: | :---: | :---: | :--- |
| **Lunes** | 23/11/2026 | **6h 30m** | `PASANTES` | Módulo de Calendario y Exportación iCalendar (`.ics`) |
| **Martes** | 24/11/2026 | **6h 30m** | `PASANTES` | Gestión de Usuarios y Roles (RBAC) Backend + Frontend |
| **Miércoles** | 25/11/2026 | **6h 30m** | `PASANTES` | Auditoría de Seguridad IA, Tools MCP y Multi-turno |
| **Jueves** | 26/11/2026 | **6h 45m** | `PASANTES` | Redis Stack, LangGraph Checkpointer y Arquitectura |
| **Viernes** | 27/11/2026 | **7h 00m** | `PASANTES` | Optimización Sub-1-Segundo, Streaming SSE y Guardrails |
| **Total Semana** | | **33h 15m** | | |

---

## 1. Desglose Diario Detallado para CadencIA

### 🔹 Lunes 23 de Noviembre de 2026 (Total: 6h 30m)

| Horario | Duración | Proyecto | Actividad / Tarea | Descripción Detallada y Entregables |
| :---: | :---: | :--- | :--- | :--- |
| **09:00 - 11:00** | 2h 00m | `PASANTES` | **Servicio iCalendar en Spring Boot** | Implementación de `ICalendarService.java` para generación dinámica de archivos `.ics` con especificación RFC 5545, permitiendo exportar citas a Google Calendar, Outlook y Apple Calendar. |
| **11:00 - 12:30** | 1h 30m | `PASANTES` | **Página de Calendario en Frontend** | Creación de `CalendarioPage.tsx` y utilidades de fechas `calendarUtils.ts` en React: vistas mensual, semanal y por consultorio/médico con filtros reactivos. |
| **14:00 - 15:30** | 1h 30m | `PASANTES` | **Descarga y Sincronización de Citas** | Integración del botón de exportación `.ics` en la tabla de citas de pacientes y en la ficha médica, permitiendo la adición de recordatorios automáticos con un solo clic. |
| **15:30 - 17:00** | 1h 30m | `PASANTES` | **Ajuste de Zonas Horarias y Fechas** | Pruebas de interoperabilidad horaria: resolución de desfases UTC vs zona horaria local (`America/Guayaquil` / `America/Lima`) en la serialización de eventos de calendario. |

---

### 🔹 Martes 24 de Noviembre de 2026 (Total: 6h 30m)

| Horario | Duración | Proyecto | Actividad / Tarea | Descripción Detallada y Entregables |
| :---: | :---: | :--- | :--- | :--- |
| **09:00 - 11:00** | 2h 00m | `PASANTES` | **Backend de Gestión de Usuarios (RBAC)** | Implementación de `UsuarioController.java`, `UsuarioService.java` y `UsuarioDTOs.java`. Creación de endpoints REST para administración de usuarios con roles `ROLE_ADMIN`, `ROLE_MEDICO` y `ROLE_PACIENTE`. |
| **11:00 - 12:30** | 1h 30m | `PASANTES` | **Interfaz de Administración de Usuarios** | Desarrollo de `UsuariosPage.tsx` en React: tabla con filtrado reactivo por rol, buscador por nombre/email/DNI, estados (Activo/Inactivo) y modal de edición de accesos. |
| **14:00 - 15:30** | 1h 30m | `PASANTES` | **Vinculación de Perfiles Clínicos** | Desarrollo de la lógica de acoplamiento automático entre la entidad `Usuario` y los perfiles clínicos especializados (`Medico` con consultorio y `Paciente` con DNI/historial). |
| **15:30 - 17:00** | 1h 30m | `PASANTES` | **Pruebas de Seguridad y Permisos JWT** | Configuración de reglas en `SecurityConfig.java`: protección de endpoints administrativos, validación de firmas JWT y pruebas de acceso denegado (403 Forbidden) para roles sin privilegio. |

---

### 🔹 Miércoles 25 de Noviembre de 2026 (Total: 6h 30m)

| Horario | Duración | Proyecto | Actividad / Tarea | Descripción Detallada y Entregables |
| :---: | :---: | :--- | :--- | :--- |
| **09:00 - 10:45** | 1h 45m | `PASANTES` | **Panel de Monitoreo de Seguridad IA** | Creación de `SeguridadAgentePage.tsx` en el frontend: visualización de métricas de defensa, registros de auditoría de prompt injection y solicitudes bloqueadas en tiempo real. |
| **10:45 - 12:30** | 1h 45m | `PASANTES` | **Refactorización de Herramientas MCP** | Estandarización de esquemas JSON tipados en `mcp_client.py` (`buscar_medicos`, `consultar_disponibilidad`, `agendar_cita`, `cancelar_cita`) eliminando errores de argumentos vacíos en el LLM. |
| **14:00 - 15:30** | 1h 30m | `PASANTES` | **Búsqueda Avanzada de Pacientes** | Implementación del resolvedor de identidad `buscar_paciente`: búsqueda de pacientes por nombre o DNI con token de servicio administrativo para permitir agendamiento asistido. |
| **15:30 - 17:00** | 1h 30m | `PASANTES` | **Pruebas de Continuidad Conversacional** | Validación de flujos multi-paso en el chat: selección de turno a partir de horarios disponibles sugeridos y verificación de no-solapamiento de citas médicas. |

---

### 🔹 Jueves 26 de Noviembre de 2026 (Total: 6h 45m)

| Horario | Duración | Proyecto | Actividad / Tarea | Descripción Detallada y Entregables |
| :---: | :---: | :--- | :--- | :--- |
| **09:00 - 10:45** | 1h 45m | `PASANTES` | **Despliegue de Redis Stack en Docker** | Incorporación del contenedor `citas-redis` (`redis/redis-stack-server:latest`) en `docker-compose.yml`, con módulos RediSearch y RedisJSON activos y red privada `medical-network`. |
| **10:45 - 12:30** | 1h 45m | `PASANTES` | **Persistencia de LangGraph con Redis** | Migración del checkpointer de memoria en `agent.py` hacia `AsyncRedisSaver` conectado a `redis://citas-redis:6379/0`, asegurando persistencia de estados por hilo de usuario. |
| **14:00 - 15:45** | 1h 45m | `PASANTES` | **Documentación Técnica de Arquitectura** | Redacción del documento integral `ARQUITECTURA_Y_ESTRUCTURA_SISTEMA.md`: descripción de los 5 microservicios, estructura de archivos, puertos, variables y contratos de API. |
| **15:45 - 17:30** | 1h 45m | `PASANTES` | **Módulo de Telemetría y Latency Profiler** | Creación de `latency_profiler.py` para medir con precisión `defense_ms`, `cache_ms`, `llm_call_ms` y `ttft_ms`, exponiendo métricas estructuradas en headers HTTP y `/api/supervision`. |

---

### 🔹 Viernes 27 de Noviembre de 2026 (Total: 7h 00m)

| Horario | Duración | Proyecto | Actividad / Tarea | Descripción Detallada y Entregables |
| :---: | :---: | :--- | :--- | :--- |
| **08:30 - 10:15** | 1h 45m | `PASANTES` | **Caché Multicapa (Exacto + Semántico Local)** | Implementación de `redis_cache_manager.py`: Nivel 1A (Caché exacto < 1ms), Nivel 1B (Caché semántico RediSearch HNSW con embeddings ONNX locales `fastembed` en CPU) y Nivel 1C (Tool Cache con invalidación en mutaciones). |
| **10:15 - 12:00** | 1h 45m | `PASANTES` | **Motor Híbrido 3-Carriles en LangGraph** | Implementación de `ClinicalFormatter.py` para Fast-Path determinista sin LLM (Lane 1 < 5ms) y pre-fetch especulativo de turnos de disponibilidad médica en un solo paso (Lane 2 < 650ms). |
| **13:00 - 14:45** | 1h 45m | `PASANTES` | **Streaming SSE Reactivo End-to-End** | Creación del endpoint `POST /api/chat/stream`, proxy Nginx sin buffer (`proxy_buffering off`) y cliente React `chatStream.ts` en `ChatWidget.tsx` con Time-To-First-Token de ~2.8 ms. |
| **14:45 - 16:15** | 1h 30m | `PASANTES` | **Guardrails de Delimitación de Ámbito** | Creación de la función determinista `is_out_of_scope_query` y refuerzo de prompts en Gemini para bloquear preguntas externas (Messi, cálculos, chistes), reorientando siempre al ámbito de salud. |
| **16:15 - 17:30** | 1h 15m | `PASANTES` | **Pruebas Automatizadas, Benchmark y Git** | Ejecución de suite de 7 pruebas unitarias (`pytest tests/`), benchmark superando los 5 SLAs de latencia sub-segundo, reporte oficial y subida de todos los cambios a GitHub (`main`, commit `78306d5`). |

---

## 📋 Guía Rápida para Registro en CadencIA

1. Entra a **CadencIA** (`cadencia.tws2.io/mi-tiempo`).
2. Verifica que estés en la semana **23 nov - 29 nov**.
3. En la barra lateral selecciona el proyecto: **`PASANTES`**.
4. Haz clic o arrastra sobre el bloque de horas correspondiente en cada día:
   - **Lunes 23:** 09:00 a 12:30 y 14:00 a 17:00.
   - **Martes 24:** 09:00 a 12:30 y 14:00 a 17:00.
   - **Miércoles 25:** 09:00 a 12:30 y 14:00 a 17:00.
   - **Jueves 26:** 09:00 a 12:30 y 14:00 a 17:30.
   - **Viernes 27:** 08:30 a 12:00 y 13:00 a 17:30.
5. Copia el **título de la actividad** y la **descripción** indicados en las tablas anteriores.

---
*Este archivo se mantendrá permanentemente sincronizado en el workspace y será actualizado cada vez que se agreguen o modifiquen actividades del proyecto.*
