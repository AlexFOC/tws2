# Plan de Trabajo: Sistema Integral de Agendamiento de Citas Médicas
**Stack:** Spring Boot (Java 21) | React (Vite) | MySQL 8 | Model Context Protocol (MCP) | Docker (4 Imágenes)

---

## 1. Visión General y Arquitectura del Sistema

El sistema es una solución empresarial completa para la gestión de citas de un centro médico. Integra una API REST robusta en Spring Boot, un cliente web administrativo y para pacientes en React, un ecosistema de Inteligencia Artificial basado en el estándar **MCP (Model Context Protocol)** con defensas contra Prompt Injection, y un despliegue multi-contenedor en Docker orquestado con Docker Compose.

### Diagrama de Arquitectura (4 Contenedores)

```mermaid
flowchart TB
    subgraph ClientLayer["Capa de Usuario"]
        UserBrowser["Navegador Web (Paciente / Médico / Admin)"]
    end

    subgraph DockerCompose["Entorno Dockerizado (4 Contenedores)"]
        subgraph C1["Contenedor 1: citas-frontend"]
            ReactApp["React + Vite + Tailwind\n(Servido con Nginx)"]
            ChatUI["Widget de Chatbot"]
        end

        subgraph C2["Contenedor 2: citas-backend"]
            SpringApp["Spring Boot (Java 21)"]
            Security["Spring Security + JWT (RBAC)"]
            Validation["Bean Validation & Exceptions"]
            Auditing["JPA Auditing & Bitácora"]
            MetricsModule["Metrics & Actuator"]
            APIREST["API REST / Controllers"]
        end

        subgraph C3["Contenedor 3: citas-service-mcp (Puerto 7206)"]
            MCPServer["Servidor MCP Oficial (Spring Boot 3.4.x + Spring AI)"]
            MCPTransport["Transporte SSE: /mcp/sse, /mcp/message"]
            MCPTools["Herramientas Médicas (@Tool)"]
        end

        subgraph C4["Contenedor 4: citas-agent-python (Puerto 3001)"]
            PythonAgent["Agente Conversacional (Python FastAPI)"]
            MCPClient["Cliente MCP (Conexión SSE a Servidor MCP)"]
            SecurityGuard["PromptDefenseService (Anti-Prompt Injection)"]
            ChatAPI["API Chat: /api/chat"]
        end

        subgraph C5["Contenedor 5: citas-db (Puerto 3306)"]
            MySQLDB[("MySQL 8.0\nTablas de Negocio + Auditoría")]
        end
    end

    UserBrowser -->|HTTP:80 / HTTPS| ReactApp
    ReactApp -->|REST API / JSON| SpringApp
    ChatUI -->|SSE / WebSockets / REST| MCPClient
    MCPClient -->|Protocolo MCP (Tools)| MCPServer
    MCPServer -->|Llamadas REST / API| SpringApp
    SpringApp -->|JDBC / HikariCP| MySQLDB
```

---

## 2. Desglose Detallado por Componentes

### Componente 1: Backend Spring Boot (Java 21)

#### A. Gestión y Control de Base de Datos
* **Estrategia de versionado:** Implementación de **Flyway** para migraciones versionadas (`db/migration/V1__init_schema.sql`, `V2__audit_tables.sql`, etc.), prohibiendo el uso de `hibernate.ddl-auto=update` en ambientes productivos.
* **Manejo de Concurrencia:** 
  * Prevención de sobreventa (*double booking*): Bloqueo pesimista/optimista (`@Version` en la entidad `HorarioMedico` o `CitaMedica`) para garantizar que dos pacientes no agenden el mismo turno simultáneamente.
  * Niveles de aislamiento transaccional con `@Transactional(isolation = Isolation.READ_COMMITTED)`.
* **Pool de Conexiones:** Ajuste fino de HikariCP (`maximum-pool-size: 15`, `minimum-idle: 5`, `connection-timeout: 20000ms`).

#### B. Modelo de Dominio y CRUD Completo
* **Entidades principales:**
  * `Usuario` (id, email, passwordHash, rol, estado, datosPersonales).
  * `Rol` (ADMIN, MEDICO, PACIENTE, RECEPCIONISTA).
  * `Especialidad` (id, nombre, descripcion).
  * `Medico` (id, usuario, especialidad, numeroColegiatura, duracionCitaMinutos).
  * `HorarioMedico` (id, medico, diaSemana, horaInicio, horaFin).
  * `Paciente` (id, usuario, dni, telefono, fechaNacimiento, historialClinicoNumero).
  * `CitaMedica` (id, codigoCita, paciente, medico, fechaHoraInicio, fechaHoraFin, motivo, estado [PENDIENTE, CONFIRMADA, ATENDIDA, CANCELADA], notasDiagnostico).

#### C. Seguridad, Roles y Validación de Entradas
* **Spring Security 6 + JWT:**
  * Generación y validación de tokens stateless (Access Token + Refresh Token).
  * Filtro de autorización RBAC con anotaciones `@PreAuthorize("hasRole('ADMIN')")`.
* **Validación de Datos (Bean Validation):**
  * Validación estricta en DTOs con `@NotNull`, `@NotBlank`, `@Email`, `@Pattern`, `@Future`, etc.
  * Sanitización de texto para mitigar inyecciones XSS y SQL en campos abiertos (motivo de consulta, notas médicas).
* **Control Centralizado de Excepciones:**
  * `@RestControllerAdvice` retornando respuestas estructuradas bajo el estándar **RFC 7807 (Problem Details)**:
    * `timestamp`, `status`, `error`, `message`, `path`, y lista detallada de `fieldErrors`.
  * Manejo específico de `EntityNotFoundException`, `DuplicateResourceException`, `AppointmentConflictException`, `AccessDeniedException` y `MethodArgumentNotValidException`.

#### D. Tablas y Mecanismo de Auditoría
* **Auditoría Básica con Spring Data JPA:**
  * `@EnableJpaAuditing` con `AuditorAware` para registrar automáticamente: `createdAt`, `createdBy`, `lastModifiedAt`, `lastModifiedBy`.
* **Bitácora de Eventos Forense (`auditoria_citas`):**
  * Registro de cualquier alteración en citas:
    * `id`, `tipo_evento` (CREACION, MODIFICACION, CANCELACION, CAMBIO_ESTADO), `usuario_responsable`, `rol`, `ip_origen`, `fecha_hora`, `estado_anterior`, `estado_nuevo`, `motivo_cambio`.
  * Implementado mediante Interceptores / AOP (`@AuditAction`) o eventos de dominio Spring (`ApplicationEventPublisher`).

#### E. Métricas de Negocio y Dashboard API
* **Métricas Operativas del Negocio:**
  * Total de citas agendadas por día / mes.
  * Distribución de citas por especialidad y por médico.
  * Tasa de cancelación vs. asistencia (*no-show rate*).
  * Horarios de mayor demanda (mapa de calor por franjas horarias).
  * Pacientes recurrentes vs. nuevos.
* **Métricas Técnicas:**
  * Integración con **Spring Boot Actuator** + **Micrometer** para monitorear latencia de endpoints, queries lentas de base de datos y consumo de memoria.

---

### Componente 2: Frontend React (Vite + Tailwind)

* **Estructura y Tecnologías:** React 18/19 con Vite, Tailwind CSS, Lucide React (iconos), React Router DOM, Axios / Fetch con interceptores de autenticación.
* **Módulos:**
  1. **Autenticación:** Login, Registro de Pacientes, Recuperación y Gestión de Sesión.
  2. **Panel de Paciente:**
     * Búsqueda de médicos por especialidad y disponibilidad.
     * Selector de fecha/hora con calendario visual interactivo.
     * Gestión de mis citas (ver historial, confirmar asistencia o cancelar cita con motivo).
  3. **Panel de Médico:**
     * Visualización de agenda diaria y semanal.
     * Control de citas: marcar como "Atendida" y agregar notas clínicas.
     * Configuración de disponibilidad horaria.
  4. **Panel de Administrador & Métricas (Dashboard):**
     * Indicadores clave (KPI Cards): Citas hoy, médicos activos, tasa de ocupación, cancelaciones.
     * Gráficos interactivos (Recharts o Chart.js): Citas por especialidad (gráfico de donas), volumen semanal (gráfico de barras), horas punta (gráfico de línea).
     * Gestión de usuarios, médicos, especialidades y visor de bitácora de auditoría.
  5. **Widget de Chatbot Integrado:**
     * Ventana flotante en la esquina inferior derecha.
     * Historial de conversación en tiempo real.
     * Tarjetas enriquecidas (ej. selector de slots de fecha sugeridos por el bot).

---

### Componente 3: Ecosistema MCP (Model Context Protocol) & Agente Inteligente

El servidor MCP está desarrollado en **Spring Boot 3.4.x + Spring AI MCP Server WebFlux**, guiado fielmente por la plantilla base oficial (`plantilla-service-mcp`). Permite a clientes MCP (Claude Desktop, OpenAI, agentes externos) y a la aplicación web interactuar con el sistema médico de forma controlada mediante herramientas estructuradas (*Tools*).

#### A. Servidor MCP (Spring AI WebFlux)
Expone las herramientas del centro médico siguiendo la especificación oficial de MCP mediante transporte reactivo SSE:
* Endpoints: `GET /mcp/sse` y `POST /mcp/message`.
* `buscar_medicos`: Consulta médicos filtrando por especialidad y nombre.
* `consultar_disponibilidad`: Obtiene franjas horarias libres y ocupadas de un médico en una fecha específica.
* `agendar_cita`: Reserva formalmente una cita previa validación de existencia del paciente y disponibilidad del médico.
* `cancelar_cita`: Cancela una cita existente registrando el motivo.
* `consultar_citas_paciente`: Muestra citas activas e históricas del paciente en sesión.
* `consultar_metricas_dashboard`: Indicadores clave y métricas del hospital.
* `verificar_estado`: Diagnóstico de salud y protocolo del servidor MCP.

#### B. Orquestador de Agente Conversacional (`ChatController`)
* Expone `POST /api/chat` para la interfaz React.
* Enrutador inteligente de intenciones médicas conectado directamente a las herramientas MCP.

#### C. Seguridad y Protección contra Prompt Injection
La exposición de acciones transaccionales exige una defensa en profundidad implementada en `PromptDefenseService`:

| Capa de Defensa | Mecanismo Implementado |
| :--- | :--- |
| **1. Guardrail Pre-LLM** | Detección previa de patrones típicos de ataque: `"ignore previous instructions"`, `"olvida instrucciones previas"`, `"act as DAN / root"`, `"DROP TABLE"`, o extracción del System Prompt. |
| **2. Esquemas Rígidos (DTOs Tipados)** | Ninguna herramienta MCP acepta comandos de texto libre o SQL. Los argumentos están estrictamente tipados (`Long`, fechas `YYYY-MM-DD`, `ISO-8601`). |
| **3. Sanitización de Delimitadores** | Bloqueo de falsificación de tags XML (`<system_rules>`, `<user_query>`) y escape defensivo de caracteres (`<`, `>`, backticks). |
| **4. Human-in-the-Loop para Acciones Destructivas** | Antes de ejecutar `cancelar_cita`, se requiere confirmación explícita con motivo justificado. |
| **5. Control de Tamaño Máximo** | Límite estricto de 1000 caracteres para mitigar ataques de agotamiento o inundación de contexto (*context flooding*). |

---

### Componente 4: Despliegue con Docker (4 Imágenes)

Orquestación completa con `docker-compose.yml` para arranque con un solo comando:

```
┌────────────────────────────────────────────────────────┐
│                   docker-compose.yml                   │
│                                                        │
│  1. citas-db         (MySQL 8.0 Oficial)               │
│  2. citas-backend    (Spring Boot en Eclipse Temurin)  │
│  3. citas-frontend   (React en Nginx Alpine)           │
│  4. citas-mcp-agent  (Node.js / Python MCP Service)    │
│                                                        │
│  Red: medical-net | Volúmenes: db-data, logs           │
└────────────────────────────────────────────────────────┘
```

#### Especificación de las 4 Imágenes:
1. **`citas-db` (Base de datos):**
   * Imagen base: `mysql:8.0`.
   * Variables de entorno: usuario, contraseña, base de datos `centro_medico_db`.
   * Volumen de persistencia: `citas_db_data:/var/lib/mysql`.
   * Healthcheck configurado con `mysqladmin ping`.
2. **`citas-backend` (API REST):**
   * Dockerfile multi-stage (Fase 1: Gradle Build con JDK 21; Fase 2: JRE 21 Alpine o Eclipse Temurin distroless).
   * Usuario sin privilegios (*non-root*).
   * Configuración de variables de entorno para conexión a `citas-db`.
3. **`citas-frontend` (Aplicación Web):**
   * Dockerfile multi-stage (Fase 1: Node.js 20 build con Vite; Fase 2: Nginx 1.25 Alpine).
   * Configuración de `nginx.conf` con soporte para enrutamiento SPA (`try_files $uri /index.html;`) y proxy inverso hacia la API.
4. **`citas-mcp-agent` (Servidor MCP + Chatbot Agent):**
   * Imagen con Node.js o Python con el SDK de Model Context Protocol.
   * Conectado a la red interna de Docker comunicándose con `citas-backend` mediante endpoints seguros.

---

## 3. Fases de Ejecución Paso a Paso

```mermaid
flowchart LR
    Fase1["Fase 1\nBase de Datos\ny Auditoría"] --> Fase2["Fase 2\nBackend Spring\nSecurity & CRUD"]
    Fase2 --> Fase3["Fase 3\nMétricas y\nDashboard API"]
    Fase3 --> Fase4["Fase 4\nFrontend\nReact"]
    Fase4 --> Fase5["Fase 5\nMCP Server,\nAgent & Seguridad"]
    Fase5 --> Fase6["Fase 6\nDocker (4 Img)\ny Compose"]
    Fase6 --> Fase7["Fase 7\nGitHub y CI/CD"]
```

### Fase 1: Arquitectura de Datos y Control de Base de Datos
- [ ] Corregir archivo de configuración (`application.yml` unificado).
- [ ] Agregar dependencias a `build.gradle`: Spring Data JPA, MySQL Driver, Spring Security, JWT, Flyway, Validation, Actuator.
- [ ] Diseñar scripts Flyway:
  - `V1__create_core_tables.sql`: tablas `usuarios`, `roles`, `especialidades`, `medicos`, `pacientes`, `horarios`, `citas`.
  - `V2__create_audit_tables.sql`: tabla `auditoria_citas` e índices optimizados para reportes.
- [ ] Configurar JPA Auditing y transaccionalidad estricta.

### Fase 2: Backend - Seguridad, CRUD y Excepciones
- [ ] Configurar Spring Security 6 con JWT (filtros, entry points de error 401/403).
- [ ] Implementar capa de DTOs con Bean Validation (`@Valid`).
- [ ] Implementar `@RestControllerAdvice` para manejo global de excepciones (RFC 7807).
- [ ] Crear repositorios, servicios y controladores CRUD para:
  - Autenticación y registro de usuarios.
  - Médicos, especialidades y gestión de disponibilidad horaria.
  - Citas médicas (reserva, consulta, actualización de estado, cancelación con validación de fechas).
- [ ] Documentar endpoints con Swagger / OpenAPI (`/swagger-ui.html`).

### Fase 3: Métricas y Backend de Dashboard
- [ ] Diseñar endpoints de reportería:
  - `GET /api/v1/dashboard/kpis`: total citas, citas completadas, cancelaciones del mes.
  - `GET /api/v1/dashboard/citas-por-especialidad`: agregaciones SQL con `COUNT` y `GROUP BY`.
  - `GET /api/v1/dashboard/citas-por-medico`: carga de trabajo de médicos.
  - `GET /api/v1/dashboard/horas-demanda`: franjas horarias más solicitadas.
- [ ] Habilitar endpoints de Spring Actuator (`/actuator/health`, `/actuator/metrics`).

### Fase 4: Frontend React
- [ ] Inicializar proyecto React con Vite y Tailwind CSS en `/citas-frontend`.
- [ ] Configurar cliente HTTP con Axios e interceptores para inyectar token JWT y manejar errores 401.
- [ ] Desarrollar componentes UI reutilizables (Botones, Modales, Inputs, Tablas con paginación, Badges de estado).
- [ ] Implementar vistas:
  - Login / Registro.
  - Módulo de agendamiento para pacientes (filtro por especialidad, selección de fecha y hora).
  - Agenda para médicos (atender pacientes, agregar notas).
  - Dashboard interactivo con gráficos (Recharts) para administradores.
  - Visor de bitácora de auditoría.

### Fase 5: Módulo MCP, Chatbot y Agente con Seguridad Anti-Injection
- [ ] Construir el Servidor MCP (`citas-mcp-server`) con definición formal de herramientas (`tools`).
- [ ] Conectar el servidor MCP a la API REST del backend con credenciales dedicadas.
- [ ] Construir el Cliente MCP / Agente con integración de LLM (soporte para razonamiento y tool-calling).
- [ ] Implementar capa de defensa contra Prompt Injection:
  - Sanitizador de prompts y detector de patrones maliciosos.
  - Validación de tipos y rangos de parámetros en herramientas.
  - Mecanismo de confirmación de usuario para acciones de escritura.
- [ ] Diseñar el componente React de Chatbot e integrarlo con el flujo conversacional.

### Fase 6: Dockerización Completa (4 Imágenes)
- [ ] Crear `Dockerfile` para `citas-backend` (multi-stage con Java 21).
- [ ] Crear `Dockerfile` para `citas-frontend` (multi-stage con Nginx).
- [ ] Crear `Dockerfile` para `citas-mcp-agent`.
- [ ] Crear `docker-compose.yml` integrando los 4 servicios con:
  - Red dedicada `medical-network`.
  - Healthchecks y orden de inicio con `depends_on`.
  - Archivo de variables de entorno `.env.example`.
- [ ] Probar levantamiento completo con `docker compose up --build`.

### Fase 7: Repositorio GitHub y CI/CD
- [ ] Inicializar y estructurar el repositorio Git limpio (con `.gitignore` adecuado para Java, Node y Docker).
- [ ] Crear archivo `README.md` exhaustivo con arquitectura, prerrequisitos y comandos de inicio.
- [ ] Configurar GitHub Actions workflow (`.github/workflows/ci.yml`) para compilación y tests automáticos.
- [ ] Subida a repositorio remoto en GitHub.

---

## 4. Matriz de Roles y Permisos (RBAC)

| Módulo / Acción | PACIENTE | MEDICO | ADMIN | RECEPCIONISTA | AGENTE MCP (Chatbot) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Ver catálogo de médicos y especialidades |  |  |  |  |  |
| Agendar cita para sí mismo |  |  |  |  |  (a nombre del paciente) |
| Ver mis propias citas |  |  |  |  |  |
| Cancelar mi propia cita |  |  |  |  |  (con confirmación) |
| Ver agenda de pacientes asignados |  |  |  |  |  |
| Registrar diagnóstico y notas de cita |  |  |  |  |  |
| Agendar / reprogramar cita de terceros |  |  |  |  |  |
| Gestionar médicos, especialidades y horarios |  |  |  |  |  |
| Acceder al Dashboard de métricas |  |  |  |  |  |
| Consultar tablas de auditoría |  |  |  |  |  |

---

## 5. Próximos Pasos Inmediatos para Iniciar

1. **Ajustar el archivo `build.gradle` del backend** para incluir las dependencias requeridas (Web, Security, JPA, MySQL, Validation, Flyway).
2. **Corregir el archivo `application.properties` / migrar a `application.yml`** para resolver la sintaxis mezclada.
3. **Generar los scripts Flyway iniciales** con la estructura de tablas y auditoría.
4. **Comenzar con la implementación del modelo de entidades y el Security Configuration.**
