# 🏥 Arquitectura Integral y Estructura del Sistema — Centro Médico

Este documento detalla la **arquitectura tecnológica completa**, el **inventario exhaustivo archivo por archivo** (explicando la responsabilidad de cada uno) y el **funcionamiento operativo en vivo** del sistema hospitalario y su ecosistema de Inteligencia Artificial Clínica con MCP y Redis.

---

## 1. Visión General de la Arquitectura

El sistema está diseñado bajo un modelo de **microservicios contenerizados (Docker Compose)**, aplicando principios de **The Twelve-Factor App**, control de accesos basado en roles (**RBAC**), persistencia distribuida y comunicación desacoplada mediante el **Model Context Protocol (MCP)**.

```mermaid
flowchart TD
    subgraph Cliente["🖥️ Capa de Presentación (Navegador Web)"]
        User["Usuario / Paciente / Médico / Admin"]
    end

    subgraph Frontend["🌐 citas-frontend (React 19 + Nginx :3000)"]
        Nginx["Nginx Reverse Proxy & Static Host"]
        SPA["React SPA + TypeScript + Vite + Tailwind"]
        ChatW["ChatWidget & ChatMessageText"]
    end

    subgraph BackendCore["☕ citas-backend (Spring Boot 3.4 :8080)"]
        Security["Spring Security + JWT (HMAC-SHA256)"]
        Controllers["REST Controllers (Citas, Pacientes, Médicos, etc.)"]
        Services["Domain Services & Business Logic"]
        Auditing["JPA Auditing & Trazabilidad"]
    end

    subgraph Database["🗄️ citas-db (MySQL 8.0 :3306)"]
        MySQL[("centro_medico_db (Tablas & Índices)")]
    end

    subgraph MCPServer["🔌 citas-service-mcp (Spring AI WebFlux :7206)"]
        MCPEndpoint["Endpoint SSE (/mcp/sse)"]
        ToolBeans["Tools: CitaTools, MedicoTools, PacienteTool, DashboardTools"]
    end

    subgraph AgentPython["🧠 citas-agent-python (FastAPI + LangGraph :3001)"]
        FastAPI["FastAPI Server (/api/chat)"]
        Defense["Prompt Injection Defense (Pre-LLM)"]
        Router["Deterministic Fast-Router (0ms)"]
        StateGraph["LangGraph StateGraph Engine"]
        Skills["Skills: Consulta MCP, Fuera Ámbito, Saludo, Asesor"]
        MCPClient["MCP Client SSE + Resilient REST Fallback"]
    end

    subgraph CacheStore["⚡ citas-redis (Redis Stack Server :6379)"]
        RedisDB[("Redis DB 0: Checkpoints LangGraph & RediSearch")]
    end

    subgraph ExternalLLM["☁️ Google AI Cloud"]
        Gemini["Google Gemini 3.5 Flash Lite"]
    end

    User -->|HTTP / SPA Navigation| Nginx
    Nginx -->|Sirve Assets Estáticos| SPA
    SPA -->|REST API /api/v1/*| Nginx
    Nginx -->|Proxy Pass :8080| Security
    Security --> Controllers --> Services --> Auditing --> MySQL

    ChatW -->|POST /api/chat| Nginx
    Nginx -->|Proxy Pass :3001| FastAPI
    FastAPI --> Defense --> Router --> StateGraph
    StateGraph <-->|Guarda / Carga Estados de Hilo| RedisDB
    StateGraph --> Skills
    Skills --> MCPClient
    MCPClient -.->|SSE Protocol :7206| MCPEndpoint --> ToolBeans --> Services
    MCPClient -->|Fallback REST Directo :8080| Controllers
    Skills <-->|Tool Calling & Síntesis| Gemini
```

---

## 2. Cómo Funciona Actualmente el Sistema (Flujos en Vivo)

### Flujo 1: Autenticación, JWT y RBAC
1. El usuario inicia sesión en `http://localhost:3000/login` con sus credenciales.
2. `citas-backend` valida la contraseña con `BCryptPasswordEncoder` y genera un token JWT firmado (`HS256`) con expiración de 24 horas (`86400000 ms`).
3. El JWT incluye `sub`, `id`, `nombreCompleto` y su rol (`ROLE_PACIENTE`, `ROLE_MEDICO`, `ROLE_ADMIN`).
4. El frontend guarda el token en `localStorage` y lo adjunta en cada petición mediante interceptores de Axios (`Authorization: Bearer <token>`).
5. **RBAC en Pantallas:**
   * **Paciente:** Puede ver y agendar sus citas, consultar médicos y ver su calendario personal. No tiene acceso a Usuarios, Auditoría ni métricas globales.
   * **Médico:** Gestiona sus citas asignadas, ve su agenda y horarios de consultorio.
   * **Administrador:** Control total: gestión de usuarios, roles, auditoría del sistema, métricas KPI y administración global de citas.

### Flujo 2: Operaciones Clínicas y Agendamiento
1. Las citas respetan la regla de negocio de **30 minutos de duración**, validando solapamientos de horarios mediante `ConflictoHorarioException`.
2. Al crearse una cita médica, se genera un código alfanumérico único rastreable (ej. `CIT-20261126-751BFF`).
3. Cada acción de inserción, modificación o cancelación registra un evento de auditoría en la tabla `auditoria_citas` gracias a `JpaAuditingConfig` y `AuditorAwareImpl`.

### Flujo 3: Asistente Conversacional Inteligente (LangGraph + Gemini)
1. **Recepción:** El usuario envía un mensaje desde el widget flotante (`ChatWidget.tsx`) o la página dedicada (`ChatPage.tsx`).
2. **Defensa Activa (Pre-LLM):** `PromptDefenseService` en Python analiza en 0 ms patrones de inyección (intentos de override, jailbreaks, comandos SQL, delimitadores maliciosos). Si es malicioso, se bloquea y se registra en auditoría.
3. **Enrutamiento Ultrarrápido (Fast-Router):** `graph.py` detecta palabras clave clínicas en 0 ms y envía directamente la intención a `CONSULTA_MCP`, evitando gastar 1.5s en una llamada clasificadora al LLM.
4. **Persistencia en Redis Stack:** El agente consulta `citas-redis` con el `thread_id` del usuario (`conv_<user_id>`). Si hay historial previo, lo recupera para entender pronombres y referencias pasadas.
5. **Resolución de Tools:**
   * Si el usuario consulta horarios de una especialidad (ej. *"horarios de Cardiología para el lunes"*), el agente utiliza su directorio clínico inyectado y llama directamente a `consultar_disponibilidad` en un solo paso.
   * Si el servidor SSE de Spring AI pierde conexión por tiempo de inactividad, `mcp_client.py` conmuta de forma transparente al fallback REST (`~20ms`), auto-resolviendo fechas y especialidades sin fallar.
6. **Guardrails RBAC:** Si un paciente intenta consultar auditoría o usuarios mediante el chat, el agente genera una denegación personalizada y amable, recordándole las acciones clínicas permitidas para su rol.
7. **Respuesta Rápida:** Gemini 3.5 Flash Lite sintetiza la respuesta con un límite de tokens óptimo, entregando el resultado en **1.5s a 3.4s**.
8. **Renderizado en Frontend:** `ChatMessageText.tsx` formatea el texto en negritas, listas y enlaces limpios sin mostrar asteriscos crudos.

---

## 3. Inventario Detallado Archivo por Archivo

### 3.1. Raíz del Repositorio (`/`)

* **[docker-compose.yml](file:///c:/Users/Alex/Desktop/Tws2/docker-compose.yml):** Manifiesto de orquestación de los 6 contenedores (`citas-db`, `citas-backend`, `citas-redis`, `citas-service-mcp`, `citas-agent-python`, `citas-frontend`), asignación de red interna `medical-network`, volúmenes persistentes, healthchecks y límites de CPU y memoria RAM.
* **[.env](file:///c:/Users/Alex/Desktop/Tws2/.env):** Archivo central de variables de entorno (ignorado en Git) con credenciales de base de datos, llaves API de Gemini/OpenAI, secretos JWT, URLs de servicios y puertos.
* **[.env.example](file:///c:/Users/Alex/Desktop/Tws2/.env.example):** Plantilla documentada para recrear las variables de entorno en nuevos despliegues.
* **[.gitignore](file:///c:/Users/Alex/Desktop/Tws2/.gitignore):** Exclusiones de Git (archivos `.env`, `node_modules`, `target`, `build`, carpetas `.idea` y `.vscode`).
* **[README.md](file:///c:/Users/Alex/Desktop/Tws2/README.md):** Documentación general del repositorio y guía de inicio rápido.
* **[docker/mysql/init.sql](file:///c:/Users/Alex/Desktop/Tws2/docker/mysql/init.sql):** Script DDL ejecutado por MySQL al iniciar por primera vez: crea tablas `usuarios`, `pacientes`, `medicos`, `especialidades`, `horarios_medicos`, `citas_medicas` y `auditoria_citas`.
* **[docker/mysql/seed_data.sql](file:///c:/Users/Alex/Desktop/Tws2/docker/mysql/seed_data.sql):** Datos de prueba iniciales (médicos cardiólogos, pediatras, pacientes y citas de ejemplo).

---

### 3.2. Módulo Backend Core: `citas-backend` (Spring Boot 3.4 / Java 21)

#### Raíz y Configuración del Backend
* **[citas-backend/Dockerfile](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/Dockerfile):** Construcción multi-stage (Gradle builder con Eclipse Temurin 21 JDK y runtime ligero Alpine JRE).
* **[citas-backend/build.gradle](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/build.gradle):** Dependencias de Spring Boot Starter Web, JPA, Security, Validation, MySQL Connector y Lombok.
* **[citas-backend/src/main/resources/application.yml](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/resources/application.yml):** Configuración de Datasource JDBC, Hibernate JPA DDL (`none`), logging y secretos JWT.

#### Paquete Principal y Configuración
* **[CitasBackendApplication.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/CitasBackendApplication.java):** Clase principal anotada con `@SpringBootApplication` y `@EnableJpaAuditing`.
* **[DataInitializer.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/configuracion/DataInitializer.java):** Semilla de datos que asegura que el usuario administrador (`admin@centromedico.com`) y especialidades base existan al arrancar.
* **[FlexibleLocalDateTimeDeserializer.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/configuracion/FlexibleLocalDateTimeDeserializer.java):** Deserializador Jackson personalizado para parsear múltiples formatos de fecha/hora (`ISO-8601`, `YYYY-MM-DD HH:mm:ss`, `YYYY-MM-DDTHH:mm`).

#### Modelos de Dominio (`modelo/`)
* **[Usuario.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/Usuario.java):** Entidad de usuario para autenticación (email, contraseña cifrada con BCrypt, nombre, apellido, rol y estado activo).
* **[Rol.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/Rol.java):** Enum de roles del sistema (`ROLE_ADMIN`, `ROLE_MEDICO`, `ROLE_PACIENTE`).
* **[Paciente.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/Paciente.java):** Perfil clínico del paciente (DNI, teléfono, dirección, fecha de nacimiento, contacto de emergencia y relación OneToOne con Usuario).
* **[Medico.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/Medico.java):** Perfil profesional del médico (número de colegiatura, consultorio, duración de cita y relación con Especialidad y Usuario).
* **[Especialidad.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/Especialidad.java):** Especialidades médicas (Cardiología, Pediatría, Medicina General, etc.).
* **[HorarioMedico.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/HorarioMedico.java):** Franjas horarias configuradas por médico (día de la semana, hora inicio, hora fin).
* **[CitaMedica.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/CitaMedica.java):** Cita médica agendada (código único, médico, paciente, fecha/hora inicio y fin, motivo, estado y observaciones).
* **[EstadoCita.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/modelo/EstadoCita.java):** Estados del ciclo de vida de la cita (`PROGRAMADA`, `CONFIRMADA`, `COMPLETADA`, `CANCELADA`, `NO_ASISTIO`).

#### Repositorios JPA (`repositorio/`)
* **[UsuarioRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/UsuarioRepository.java):** Búsqueda por email, verificación de existencia y filtros por rol/activo.
* **[PacienteRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/PacienteRepository.java):** Búsqueda por DNI, por ID de usuario y búsqueda flexible por nombre o apellido.
* **[MedicoRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/MedicoRepository.java):** Filtros por especialidad, médicos activos y búsqueda por ID de usuario.
* **[HorarioMedicoRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/HorarioMedicoRepository.java):** Búsqueda de disponibilidad horaria por médico y día de la semana.
* **[CitaMedicaRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/CitaMedicaRepository.java):** Consultas de solapamiento de horarios, búsqueda por código único, citas por médico, citas por paciente y rango de fechas.
* **[EspecialidadRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/EspecialidadRepository.java):** Catálogo de especialidades activas.
* **[DashboardRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/DashboardRepository.java):** Consultas agregadas nativas para KPIs (total citas hoy, citas completadas, tasa de cancelación, etc.).
* **[AuditoriaCitaRepository.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/repositorio/AuditoriaCitaRepository.java):** Consultas de registros de trazabilidad histórica.

#### Servicios (`servicio/`)
* **[AuthService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/AuthService.java):** Lógica de login, validación de contraseñas, registro de nuevos pacientes y emisión de tokens JWT.
* **[CitaService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/CitaService.java):** Núcleo de agendamiento: valida disponibilidad del médico, calcula duración de 30 min, evita solapamientos y gestiona cancelaciones con motivo.
* **[MedicoService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/MedicoService.java):** Cálculo dinámico de turnos disponibles por médico y fecha (slots de 30 min libres vs ocupados).
* **[PacienteService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/PacienteService.java):** CRUD y búsqueda de pacientes por DNI o coincidencia de texto.
* **[UsuarioService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/UsuarioService.java):** Administración de usuarios, asignación de roles y activación/desactivación de cuentas.
* **[EspecialidadService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/EspecialidadService.java):** Listado y gestión del catálogo de especialidades.
* **[DashboardService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/DashboardService.java):** Consolidación de métricas hospitalarias para el panel administrativo.
* **[AuditoriaService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/AuditoriaService.java):** Búsqueda y filtrado de registros de auditoría por rango de fechas o usuario.
* **[ICalendarService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/servicio/ICalendarService.java):** Generación de archivos de calendario estándar `.ics` para importar citas en Google Calendar o Outlook.

#### Controladores REST (`controlador/`)
* **[AuthController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/AuthController.java):** Endpoints públicos `/api/v1/auth/login` y `/api/v1/auth/registro`.
* **[CitaController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/CitaController.java):** Endpoints `/api/v1/citas` (crear, listar, cancelar, buscar por código y exportar `.ics`).
* **[MedicoController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/MedicoController.java):** Endpoints `/api/v1/medicos` y `/api/v1/medicos/{id}/disponibilidad`.
* **[PacienteController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/PacienteController.java):** Endpoints `/api/v1/pacientes` (gestión y búsqueda por DNI/nombre).
* **[UsuarioController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/UsuarioController.java):** Endpoints `/api/v1/usuarios` protegidos para Administradores.
* **[EspecialidadController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/EspecialidadController.java):** Endpoint `/api/v1/especialidades`.
* **[DashboardController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/DashboardController.java):** Endpoints `/api/v1/dashboard/kpis` y `/api/v1/dashboard/resumen`.
* **[AuditoriaController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/controlador/AuditoriaController.java):** Endpoints `/api/v1/auditoria/buscar` para consulta de logs del sistema.

#### Seguridad y JWT (`seguridad/`)
* **[SecurityConfig.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/SecurityConfig.java):** Configuración de `SecurityFilterChain`, CORS, deshabilitación de CSRF y reglas de rutas públicas vs privadas.
* **[JwtTokenProvider.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/JwtTokenProvider.java):** Generación, firma y validación de tokens JWT.
* **[JwtAuthenticationFilter.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/JwtAuthenticationFilter.java):** Filtro HTTP que intercepta el encabezado `Authorization`, extrae el token e inyecta la autenticación en el `SecurityContext`.
* **[UserDetailsServiceImpl.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/UserDetailsServiceImpl.java):** Carga los detalles del usuario desde la base de datos a Spring Security.
* **[UserDetailsImpl.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/UserDetailsImpl.java):** Implementación de `UserDetails` con datos del usuario y sus `GrantedAuthority`.
* **[JwtAuthenticationEntryPoint.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/JwtAuthenticationEntryPoint.java):** Manejador de error 401 Unauthorized para peticiones sin token válido.
* **[JwtAccessDeniedHandler.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/seguridad/JwtAccessDeniedHandler.java):** Manejador de error 403 Forbidden para usuarios que intentan acceder a rutas fuera de su rol.

#### Auditoría JPA (`auditoria/`)
* **[JpaAuditingConfig.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/auditoria/JpaAuditingConfig.java):** Habilita la auditoría automática de entidades.
* **[AuditorAwareImpl.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/auditoria/AuditorAwareImpl.java):** Resuelve el email del usuario logueado desde el `SecurityContext` para asignarlo a `creado_por` y `modificado_por`.
* **[EntidadAuditable.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/auditoria/EntidadAuditable.java):** Clase base con campos de fecha y usuario de creación/modificación.
* **[AuditoriaCita.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/auditoria/AuditoriaCita.java):** Entidad dedicada que guarda el historial inmutable de cambios de cada cita.
* **[TipoEventoAuditoria.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/auditoria/TipoEventoAuditoria.java):** Tipos de evento (`CREACION`, `CANCELACION`, `MODIFICACION_HORARIO`, `CAMBIO_ESTADO`).

#### Manejo de Excepciones y DTOs (`excepcion/` y `dto/`)
* **[GlobalExceptionHandler.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/excepcion/GlobalExceptionHandler.java):** Captura global de excepciones (`MethodArgumentNotValidException`, `RecursoNoEncontradoException`, `ConflictoHorarioException`) devolviendo estructuras JSON uniformes.
* **[ErrorResponse.java](file:///c:/Users/Alex/Desktop/Tws2/citas-backend/src/main/java/com/centromedico/citas_backend/excepcion/ErrorResponse.java):** DTO estandarizado con timestamp, código HTTP, mensaje y lista de errores de campo.
* **`*DTOs.java`:** Clases DTO para aislar el modelo de base de datos de los payloads HTTP (`AuthDTOs`, `CitaDTOs`, `MedicoDTOs`, `PacienteDTOs`, `UsuarioDTOs`, `DashboardDTOs`, `AuditoriaDTOs`, `EspecialidadDTOs`).

---

### 3.3. Módulo MCP Server: `citas-service-mcp` (Spring AI / Java 17)

* **[citas-service-mcp/Dockerfile](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/Dockerfile):** Empaquetado del microservicio con Eclipse Temurin 17 JRE.
* **[citas-service-mcp/pom.xml](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/pom.xml):** Dependencias de Spring Boot WebFlux y el starter oficial de Spring AI MCP Server (`spring-ai-mcp-server-webflux-spring-boot-starter`).
* **[MainApplication.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/MainApplication.java):** Clase principal del servidor MCP en el puerto 7206.
* **[WebClientConfig.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/config/WebClientConfig.java):** Configuración reactiva de `WebClient` apuntando a `http://citas-backend:8080/api/v1`.
* **[CorsConfig.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/config/CorsConfig.java):** Habilitación de CORS para conexiones frontend y agentes.
* **[CitaTools.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/tools/CitaTools.java):** Herramientas expuestas vía MCP anotadas con `@Tool`: `agendar_cita`, `cancelar_cita` y `consultar_citas_paciente`.
* **[MedicoTools.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/tools/MedicoTools.java):** Herramientas MCP `@Tool`: `buscar_medicos` y `consultar_disponibilidad`.
* **[PacienteTool.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/tools/PacienteTool.java):** Herramientas MCP `@Tool`: `consultar_paciente_por_dni` y `consultar_paciente_por_id`.
* **[DashboardTools.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/tools/DashboardTools.java):** Herramienta MCP `@Tool`: `consultar_metricas_dashboard`.
* **[AgentOrchestratorService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/service/AgentOrchestratorService.java):** Orquestador de herramientas para ejecución sincronizada.
* **[ChatController.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/controller/ChatController.java):** Controlador REST alternativo de mensajería MCP.
* **[PromptDefenseService.java](file:///c:/Users/Alex/Desktop/Tws2/citas-service-mcp/src/main/java/com/centromedico/mcp/security/PromptDefenseService.java):** Módulo de detección de prompt injection en Java.

---

### 3.4. Módulo Agente Inteligente: `citas-agent-python` (FastAPI / LangGraph)

* **[citas-agent-python/Dockerfile](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/Dockerfile):** Imagen basada en Python 3.11-slim con librerías compiladas (`curl`, `gcc`).
* **[citas-agent-python/requirements.txt](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/requirements.txt):** Dependencias: `fastapi`, `uvicorn`, `langgraph`, `langgraph-checkpoint-redis>=0.6.0`, `redis>=5.0.0`, `langchain-core`, `langchain-openai`, `mcp`, `python-dotenv`, `pydantic`.
* **[api_server.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/api_server.py):** Servidor HTTP FastAPI expuesto en el puerto 3001 con endpoints `/api/chat`, `/health`, `/api/tools` y `/api/supervision`.
* **[config/settings.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/config/settings.py):** Clase `Settings` que lee las variables de entorno (`GEMINI_API_KEY`, `GEMINI_MODEL`, `REDIS_URL`, `BACKEND_URL`, `MCP_SERVER_URL`).
* **[config/llm_factory.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/config/llm_factory.py):** Fábrica unificada de LLM con LangChain: configura Google Gemini (`gemini-3.5-flash-lite`) mediante endpoint compatible OpenAI con control de temperatura y límites de tokens.
* **[agent/agent.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/agent.py):** Inicializa y compila el `StateGraph` de LangGraph utilizando `AsyncRedisSaver` conectado a `redis://citas-redis:6379/0` (con fallback transparente a `MemorySaver` en RAM si Redis no estuviese disponible).
* **[agent/graph.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/graph.py):** Grafo de estados del agente:
  * Contiene el **Fast-Router** determinista que enruta en 0 ms consultas sobre citas, doctores, turnos o métricas a `consulta_mcp_skill`.
  * Define los nodos: `clasificador`, `saludo_skill`, `consulta_mcp_skill`, `fuera_ambito_skill`, `asesor_skill`.
* **[agent/state.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/state.py):** Estructura `AgentState` que transporta los mensajes, IDs de usuario, nombre, rol, botón interactivo y contexto.
* **[agent/dto/chat_dto.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/dto/chat_dto.py):** Modelos Pydantic `ChatRequest` y `ChatResponse` con soporte para alias y compatibilidad multicanal.
* **[client/mcp_client.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/client/mcp_client.py):**
  * Cliente MCP con soporte SSE y reconexión automática.
  * Catálogo canónico de herramientas con **esquemas JSON completos y fuertemente tipados** (`medicoId`, `fecha`, `pacienteId`, `criterio`, etc.) para que el LLM nunca envíe parámetros vacíos.
  * Fallback REST resiliente de alto rendimiento (`~20ms`) contra `citas-backend`, con auto-resolución de fechas y doctores.
  * Generación de token JWT administrativo de servicio para invocar endpoints protegidos (`buscar_paciente`, `consultar_auditoria`).
* **[agent/skills/consulta_mcp_skill.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/skills/consulta_mcp_skill.py):**
  * Habilidad central clínica: vincula herramientas MCP con Gemini.
  * Inyecta el directorio del staff médico en el prompt para consultar disponibilidad en un único paso.
  * Implementa control estricto de RBAC: bloquea accesos no autorizados a pacientes sobre auditoría o usuarios con respuestas empáticas generadas dinámicamente.
  * Previene bucles repetitivos si una herramienta reintenta con los mismos argumentos.
* **[agent/skills/fuera_ambito_skill.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/skills/fuera_ambito_skill.py):** Guardrail estricto que rechaza amablemente temas ajenos a la salud (matemáticas, chistes, deportes) mediante respuestas concisas (`max_tokens=140`) personalizadas al rol del usuario.
* **[agent/skills/saludo_skill.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/skills/saludo_skill.py):** Respuestas de bienvenida y cortesía, informando la fecha y hora reales de hoy con tono cálido.
* **[agent/skills/asesor_skill.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/agent/skills/asesor_skill.py):** Enrutamiento cuando el usuario solicita atención de un recepcionista humano.
* **[security/prompt_defense.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/security/prompt_defense.py):** Capa de ciberseguridad Pre-LLM: detecta inyección de instrucciones, jailbreaks, extracción de system prompt y sanitiza delimitadores maliciosos.
* **[service/chat_service.py](file:///c:/Users/Alex/Desktop/Tws2/citas-agent-python/service/chat_service.py):** Servicio coordinador que recibe el request HTTP, aplica el filtro de seguridad, invoca el grafo LangGraph con su `thread_id` en Redis y genera la respuesta final.

---

### 3.5. Módulo Almacén de Persistencia: `citas-redis` (Redis Stack)

* **Imagen Oficial:** `redis/redis-stack-server:latest`.
* **Puerto:** `6379`.
* **Volumen Asociado:** `citas_redis_data:/data`.
* **Propósito en el Sistema:**
  * Almacena los **checkpoints del StateGraph de LangGraph** (`checkpoint:conv_<user_id>:*`).
  * Mantiene el historial conversacional y contexto de cada paciente/médico de forma persistente aunque se reinicien los contenedores.
  * Soporta comandos de búsqueda e indexación vectorial (**RediSearch** `FT.INFO`, `FT.CREATE`) requeridos por la librería `redisvl` de LangGraph.
  * Límite de recursos asignados: 256MB RAM / 0.5 CPU.

---

### 3.6. Módulo Frontend: `citas-frontend` (React 19 / TypeScript / Vite / Tailwind)

#### Configuración y Servidor Web
* **[citas-frontend/nginx.conf](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/nginx.conf):** Configuración de servidor Nginx Alpine:
  * Sirve la SPA de React con compresión Gzip y fallback `try_files $uri /index.html`.
  * **Resolver DNS Dinámico:** `resolver 127.0.0.11 valid=10s ipv6=off;` que actualiza dinámicamente las IPs de los contenedores Docker cada 10 segundos, evitando errores 502 Bad Gateway tras reinicios.
  * Proxy inverso `/api/chat` hacia `http://citas-agent-python:3001/api/chat`.
  * Proxy inverso `/mcp/` hacia `http://citas-service-mcp:7206/mcp/`.
  * Proxy inverso `/api/` hacia `http://citas-backend:8080/api/`.
* **[citas-frontend/Dockerfile](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/Dockerfile):** Construcción multi-stage: Node 20 Alpine para el build de Vite y Nginx Alpine para el servidor web final.
* **[citas-frontend/vite.config.ts](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/vite.config.ts):** Configuración de compilación con plugins de React y Tailwind.
* **[citas-frontend/package.json](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/package.json):** Dependencias de React 19, React Router DOM 7, Axios, Lucide React, Tailwind CSS y date-fns.

#### Cliente HTTP y Contextos
* **[src/lib/api.ts](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/lib/api.ts):** Instancia centralizada de Axios con interceptor que añade automáticamente el header `Authorization: Bearer <token>` y captura errores 401 para redireccionar al login.
* **[src/contexts/AuthContext.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/contexts/AuthContext.tsx):** Contexto React global que almacena el estado de sesión del usuario logueado (`user`, `token`, `login()`, `logout()`, `isAuthenticated`, `hasRole()`).
* **[src/types/index.ts](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/types/index.ts):** Interfaces TypeScript del dominio (`Usuario`, `Paciente`, `Medico`, `Especialidad`, `CitaMedica`, `EstadoCita`, `Rol`, `ChatMessage`).

#### Componentes Clave
* **[src/components/Navbar.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/components/Navbar.tsx):** Barra superior de navegación adaptativa: muestra enlaces según el rol del usuario logueado (Dashboard, Citas, Calendario, Pacientes, Médicos, Usuarios, Auditoría, Seguridad).
* **[src/components/ProtectedRoute.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/components/ProtectedRoute.tsx):** Envoltura de rutas protegidas que valida si el usuario está autenticado y si cuenta con el rol requerido.
* **[src/components/ChatWidget.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/components/ChatWidget.tsx):** Widget flotante del Asistente Médico IA disponible en todas las vistas, con soporte de sugerencias rápidas, envío de mensajes y minimizado.
* **[src/components/ChatMessageText.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/components/ChatMessageText.tsx):** Parser de texto enriquecido que formatea negritas (`**texto**`), cursivas, listas con viñetas y saltos de línea de las respuestas del agente, evitando que el usuario vea asteriscos o formato crudo.

#### Páginas (`src/pages/`)
* **[LoginPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/LoginPage.tsx):** Pantalla de inicio de sesión con correo y contraseña.
* **[RegistroPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/RegistroPage.tsx):** Formulario de auto-registro de nuevos pacientes (DNI, datos clínicos y credenciales).
* **[DashboardPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/DashboardPage.tsx):** Panel con tarjetas de resumen, gráficos de citas del día y acceso rápido a funciones.
* **[CalendarioPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/CalendarioPage.tsx):** Vista de calendario interactivo semanal y mensual con citas coloreadas según su estado.
* **[CitasPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/CitasPage.tsx):** Gestión integral de citas (tabla con filtros por estado, modal para agendar cita con selección de médico/turno y cancelación con confirmación).
* **[PacientesPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/PacientesPage.tsx):** Directorio de pacientes con búsqueda por DNI o nombre y edición de ficha médica.
* **[MedicosPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/MedicosPage.tsx):** Directorio de especialistas por área médica, consultorio asignado y visualización de disponibilidad.
* **[UsuariosPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/UsuariosPage.tsx):** Panel exclusivo de Administración para creación de usuarios, asignación de roles (ADMIN, MEDICO, PACIENTE) y bloqueo de accesos.
* **[AuditoriaPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/AuditoriaPage.tsx):** Visor administrativo de trazabilidad y logs de eventos de citas.
* **[SeguridadAgentePage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/SeguridadAgentePage.tsx):** Consola de supervisión del agente: muestra estado del servidor MCP, herramientas activas, reglas de seguridad y registro de prompt injections bloqueados.
* **[ChatPage.tsx](file:///c:/Users/Alex/Desktop/Tws2/citas-frontend/src/pages/ChatPage.tsx):** Vista en pantalla completa del Asistente Médico Inteligente con historial interactivo.

---

## 4. Tabla de Puertos y Servicios del Ecosistema

| Contenedor | Tecnología | Puerto Host | Puerto Interno | Función |
| :--- | :--- | :---: | :---: | :--- |
| **`citas-frontend`** | React 19 + Nginx Alpine | **`3000`** | `80` | Interfaz web SPA y proxy inverso hacia APIs |
| **`citas-agent-python`** | FastAPI + LangGraph | **`3001`** | `3001` | Agente inteligente, guardrails y skills MCP |
| **`citas-backend`** | Spring Boot 3.4 + Java 21 | **`8080`** | `8080` | API REST empresarial, JWT y lógica clínica |
| **`citas-service-mcp`** | Spring AI WebFlux + Java 17 | **`7206`** | `7206` | Servidor MCP oficial (transporte SSE) |
| **`citas-redis`** | Redis Stack Server 7.x | **`6379`** | `6379` | Checkpoints conversacionales y RediSearch |
| **`citas-db`** | MySQL Community 8.0 | **`3306`** | `3306` | Base de datos relacional del centro médico |

---

## 5. Comandos de Administración y Mantenimiento

```powershell
# Ver estado y salud de todos los contenedores
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# Ver logs en tiempo real del agente inteligente
docker logs -f citas-agent-python

# Inspeccionar llaves y checkpoints almacenados en Redis
docker exec citas-redis redis-cli keys "*"

# Reiniciar el stack completo tras cambios en el archivo .env
docker compose down && docker compose up -d
```
