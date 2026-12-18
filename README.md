# 🏥 DocDoc Citasweb (Centro Médico) — Gestión Hospitalaria y Asistente Inteligente MCP

> **Sitio oficial en producción:** [https://tws2-nine.vercel.app/](https://tws2-nine.vercel.app/) · **Guía de servicios y precios (Cuenca, Ecuador):** [https://tws2-nine.vercel.app/informacion](https://tws2-nine.vercel.app/informacion)

> **Plataforma Integral de Gestión Hospitalaria y Telemedicina con Arquitectura de Microservicios Contenerizada en 5 Imágenes Docker, Backend REST en Spring Boot 3.4 (Java 21), Frontend React + TypeScript, Servidor Oficial Model Context Protocol (Spring AI WebFlux) y Agente Conversacional LangGraph (Python 3.11).**

---

## 👨‍💼 Ficha Técnica y Autoría del Proyecto

* **Coordinador de TI:** Ing. Bryam Romero
* **Pasante de Desarrollo:** Alex Ortiz
* **Área:** Dirección de Tecnologías de la Información y Transformación Digital
* **Organización:** Centro Médico
* **Versión de la Plataforma:** `v3.0.0-enterprise`
* **Fecha de Documentación:** Noviembre 2026

---

## 🏗️ 1. Arquitectura General del Sistema (5 Contenedores Docker)

El sistema opera bajo una arquitectura distribuida desacoplada, compuesta por cinco contenedores especializados que garantizan alta disponibilidad, aislamiento de procesos y escalabilidad horizontal:

```mermaid
flowchart TB
    subgraph ClientTier["Capa de Presentación (Navegador Web)"]
        User["Usuarios: Administrador / Médico / Paciente / Recepcionista"]
    end

    subgraph DockerCompose["Orquestación Docker Compose (5 Contenedores)"]
        subgraph C1["1. citas-frontend (Puerto 3000 / 80)"]
            ReactUI["React 18 + TypeScript + Vite"]
            Tailwind["Tailwind CSS (Tokens Semánticos)"]
            Nginx["Nginx 1.27 Alpine (Reverse Proxy & Static Files)"]
            ChatBubble["Burbuja Flotante Asistente IA"]
        end

        subgraph C2["2. citas-backend (Puerto 8080)"]
            SpringBoot["Spring Boot 3.4.2 (Java 21)"]
            SecurityLayer["Spring Security 6 + JWT (RBAC)"]
            BusinessCore["Servicios Clínicos / Reglas Anti-Solapamiento"]
            AuditCore["Auditoría Forense Inmutable"]
            ExceptionCore["Manejador Global de Excepciones (RFC 7807)"]
        end

        subgraph C3["3. citas-service-mcp (Puerto 7206)"]
            MCPCore["Spring AI + Spring WebFlux"]
            SSETransport["Transporte SSE / JSON-RPC 2.0"]
            ClinicalTools["9 Tools Clínicas: agendar, cancelar, disponibilidad..."]
        end

        subgraph C4["4. citas-agent-python (Puerto 3001)"]
            FastAPIEngine["FastAPI + Uvicorn"]
            LangGraph["LangGraph V3 (StateGraph Conversacional)"]
            PreLLMGuard["Pre-LLM Guardrail (Sanitización Activa)"]
            MCPClientEngine["Cliente MCP SSE"]
        end

        subgraph C5["5. citas-db (Puerto 3306)"]
            MySQLDB[("MySQL 8.0 Oficial\nInnoDB Buffer Pool 128M\nVolumen Persistente: citas_mysql_data")]
        end
    end

    User -->|HTTP / HTTPS:3000| Nginx
    Nginx -->|SPA Routing| ReactUI
    ReactUI -->|REST / Bearer JWT :8080| SpringBoot
    ReactUI -->|Chat HTTP :3001| FastAPIEngine
    FastAPIEngine -->|SSE / JSON-RPC :7206| MCPCore
    MCPCore -->|REST / API Interna :8080| SpringBoot
    SpringBoot -->|JDBC / HikariCP Pool :3306| MySQLDB
```

### Matriz de Servicios y Puertos en Docker

| Contenedor | Imagen | Puerto Host | Tecnología Base | Responsabilidad Principal |
| :--- | :--- | :--- | :--- | :--- |
| `citas-frontend` | `citas-frontend:latest` | `3000` (`80`) | React 18, TypeScript, Tailwind, Nginx Alpine | Interfaz de usuario responsiva, dashboards, gestión de citas y widget flotante del bot. |
| `citas-backend` | `citas-backend:latest` | `8080` | Java 21, Spring Boot 3.4, Spring Security | Núcleo de lógica clínica, reglas anti-doble reserva, control de usuarios, autenticación y auditoría. |
| `citas-service-mcp` | `citas-service-mcp:latest` | `7206` | Java 21, Spring AI, WebFlux, SSE | Servidor MCP oficial que expone de forma controlada 9 herramientas clínicas vía Server-Sent Events. |
| `citas-agent-python` | `citas-agent-python:latest` | `3001` | Python 3.11, LangGraph V3, FastAPI | Agente conversacional con procesamiento de intenciones, orquestación de herramientas y defensas de entrada. |
| `citas-db` | `mysql:8.0` | `3306` | MySQL 8.0 Community Server | Base de datos relacional transaccional ACID con inicialización automática y persistencia en volumen. |

---

## ⚙️ 2. Aspectos de Mejora y Estándares de Arquitectura en Backend (Spring Boot / Java 21)

Bajo la supervisión de la Coordinación de TI (**Bryam Romero**), se establecen los siguientes lineamientos arquitectónicos y buenas prácticas para la evolución y refactorización del código Java:

### 2.1. Definición de Variables Constantes y Centralización de Configuración
* **Eliminación de Valores Mágicos (*Magic Numbers / Magic Strings*):**
  * Ninguna clase de servicio o controlador debe contener cadenas literales o números quemados (e.g. duraciones de citas `30`, estados `"CONFIRMADA"`, rutas de endpoints o códigos de error).
* **Estructura Recomendada:**
  * Crear clases de constantes estáticas con constructores privados (o interfaces de constantes según contexto):
    * `SecurityConstants`: Claves de autorización, cabeceras `Authorization`, prefijo `Bearer `, tiempos de expiración y endpoints públicos.
    * `ClinicaConstants`: Duración estándar de consulta (30 min), franjas horarias de inicio y fin de jornada (08:00 a 18:00), antelación mínima para cancelaciones.
  * Uso de clases `@ConfigurationProperties` tipadas (e.g. `JwtProperties`, `McpClientProperties`) con validación Bean Validation (`@Validated`) para cargar configuraciones desde `application.yml` en lugar de `@Value` dispersos.

### 2.2. Estructura Correcta de Modelos (Entidades JPA vs DTOs)
* **Separación de Responsabilidades:**
  * **Entidades (`@Entity`):** Representan estrictamente el esquema de base de datos relacional. Nunca deben ser expuestas directamente en los `@RestController`.
  * **DTOs (`Data Transfer Objects`):** Registros inmutables (`records` de Java 21) o clases con anotaciones `@Getter`, `@Builder`, divididas en `XxxRequest` y `XxxResponse`.
* **Mejores Prácticas en Entidades:**
  * Todos los modelos de entidad extienden de una clase abstracta `@MappedSuperclass` llamada `EntidadAuditable` que aporta automáticamente `fechaCreacion`, `fechaModificacion`, `creadoPor` y `modificadoPor` (`@CreatedDate`, `@LastModifiedDate`).
  * Empleo obligatorio de `FetchType.LAZY` en todas las relaciones `@ManyToOne`, `@OneToOne` y `@OneToMany` para mitigar el problema de rendimiento $N+1$.
  * Control de concurrencia optimista con `@Version private Long version` en entidades críticas (`CitaMedica`) para evitar sobreescrituras concurrentes de turnos médicos.

### 2.3. Manejo de Estructura de Repository (Spring Data JPA)
* **Especialización y Consultas Declarativas:**
  * Cada repositorio debe heredar de `JpaRepository<T, ID>` y, cuando aplique búsqueda avanzada con filtros dinámicos, de `JpaSpecificationExecutor<T>`.
* **Proyecciones y Rendimiento:**
  * Para listados masivos (e.g. selector de médicos, turnos libres, métricas), utilizar **Spring Data Projections** (interfaces cerradas) para cargar únicamente las columnas necesarias de la base de datos en lugar de hidratar entidades completas.
  * Uso de consultas JPQL personalizadas con `@Query` y parámetros nombrados (`@Param`) para verificaciones críticas de solapamiento:
    ```java
    @Query("SELECT COUNT(c) > 0 FROM CitaMedica c WHERE c.medico.id = :medicoId AND c.estado NOT IN ('CANCELADA') AND :inicio < c.fechaHoraFin AND :fin > c.fechaHoraInicio")
    boolean existsSolapamientoMedico(@Param("medicoId") Long medicoId, @Param("inicio") LocalDateTime inicio, @Param("fin") LocalDateTime fin);
    ```

### 2.4. Patrón Service / Service Implementation (`Service` y `ServiceImpl`)
* **Desacoplamiento mediante Contratos:**
  * Para cada módulo de negocio, definir una interfaz clara en el paquete `servicio` (e.g. `CitaService`) y su implementación concreta en `servicio.impl` (e.g. `CitaServiceImpl`). Esto facilita la creación de pruebas unitarias con Mocks y permite cambiar implementaciones sin romper los controladores.
* **Inyección de Dependencias por Constructor:**
  * Prohibido el uso de `@Autowired` sobre campos privados (*Field Injection*). Emplear inyección por constructor utilizando `@RequiredArgsConstructor` de Lombok para garantizar que los servicios sean inmutables y fácilmente testeables.
* **Transaccionalidad Declarativa Granular:**
  * Anotar la clase de implementación con `@Transactional(readOnly = true)`.
  * Anotar únicamente los métodos de modificación (`crear`, `actualizar`, `cancelar`, `eliminar`) con `@Transactional` explícito, indicando políticas de propagación (`Propagation.REQUIRED` o `Propagation.REQUIRES_NEW` para auditoría independiente).

### 2.5. Manejo Integral de Excepciones (Globales vs Dominio)
* **Jerarquía de Excepciones Orientadas a Modelos:**
  * Ningún servicio debe lanzar `RuntimeException` genérico. Se define una jerarquía limpia:
    * `RecursoNoEncontradoException` (HTTP 404): Médico, paciente o cita no existen.
    * `ReglaNegocioException` / `ConflictoHorarioException` (HTTP 409): Intento de doble reserva, médico fuera de horario o cita duplicada.
    * `OperacionNoPermitidaException` (HTTP 403 / 400): Intentar cancelar una cita ya atendida o acceder a recursos sin rol autorizado.
* **Global Exception Handler Centralizado (`@RestControllerAdvice`):**
  * Estandarizado bajo la norma **RFC 7807 (Problem Details for HTTP APIs)**.
  * Captura específica de `MethodArgumentNotValidException` devolviendo un mapa estructurado de errores campo por campo (`campo`, `valorRechazado`, `mensaje`).
  * Buffer circular en memoria (`ConcurrentLinkedQueue` de tamaño 50) para exponer las excepciones controladas al panel del Administrador sin saturar los logs del servidor.

### 2.6. Patrón MVC en Arquitectura REST Backend
* **Flujo Unidireccional y Limpio:**
  $$\text{Request HTTP} \longrightarrow \text{Controller} \longrightarrow \text{Service Interface} \longrightarrow \text{ServiceImpl} \longrightarrow \text{Repository} \longrightarrow \text{MySQL}$$
* **Responsabilidades del Controller:**
  * Única y exclusivamente orquestar la petición HTTP: validar la entrada con `@Valid`, extraer el usuario autenticado desde el contexto de seguridad (`Authentication`), delegar al Service y retornar un `ResponseEntity<T>` con el código HTTP apropiado (`200 OK`, `201 Created`, `204 No Content`).
  * No debe existir lógica de negocio ni manipulación de base de datos dentro de los controladores.

### 2.7. Manejo de Interceptors, Filtros y Contexto MDC
* **Filtros de Seguridad (`OncePerRequestFilter`):**
  * `JwtAuthenticationFilter` intercepta cada petición entrante, extrae el token del encabezado `Authorization`, valida su firma criptográfica y establece el `SecurityContextHolder`.
* **Logging Contextual con MDC (*Mapped Diagnostic Context*):**
  * Interceptor web que genera un `traceId` (UUID) por cada petición entrante e inyecta en los logs: `[traceId] [usuario] [ip]`. Esto permite rastrear una transacción completa a través de múltiples hilos y microservicios.

### 2.8. Manejo y Persistencia de Enums Fuertemente Tipados
* **Uso Obligatorio de `@Enumerated(EnumType.STRING)`:**
  * Nunca persistir enumeraciones como ordinales numéricos (`EnumType.ORDINAL`), ya que alterar el orden de las constantes en el código corrompe la integridad referencial en la base de datos.
* **Enums Centrales del Dominio:**
  * `Rol`: `ROLE_ADMIN`, `ROLE_MEDICO`, `ROLE_PACIENTE`, `ROLE_RECEPCIONISTA`.
  * `EstadoCita`: `CONFIRMADA`, `PENDIENTE`, `ATENDIDA`, `CANCELADA`, `NO_ASISTIO`.
  * `TipoEventoAuditoria`: `CREACION`, `CANCELACION`, `REPROGRAMACION`, `REASIGNACION_MEDICO`, `MODIFICACION_USUARIO`, `RESET_PASSWORD`, `BLOQUEO_ACCESO`, `ELIMINACION`.
  * `DiaSemana`: `LUNES` a `DOMINGO` con conversión estándar a `DayOfWeek` de Java.

---

## 🎨 3. Aspectos de Mejora y Estándares en Frontend (React / TypeScript)

Para garantizar una experiencia de usuario (UX) ágil, escalable y mantenible, se incorporan las siguientes pautas de ingeniería frontend:

### 3.1. Eficiencia en Manejo de Paleta de Colores y Tokens Semánticos
* **Tokens de Color Semánticos:**
  * Centralización en `tailwind.config.js` de una paleta institucional que elimine el uso de clases de color arbitrarias.
  * Definición de roles cromáticos:
    * **Brand / Primary:** Azules hospitalarios (`#1d4ed8`, `#1e40af`) que transmiten profesionalismo y confianza clínica.
    * **Success / Atendida:** Verdes esmeralda (`#16a34a`) para turnos completados y sistemas operativos.
    * **Warning / Pendiente:** Ámbar (`#d97706`) para citas por confirmar y advertencias operativas.
    * **Danger / Cancelada:** Rojos clínicos (`#dc2626`) para cancelaciones y accesos bloqueados.
    * **Neutral / Superficies:** Grises claros (`#f8fafc`, `#ffffff`) con bordes suaves (`border-gray-100`).
* **Accesibilidad WCAG 2.1 AA:** Garantizar ratios de contraste mínimos de 4.5:1 en textos sobre fondos de color.

### 3.2. Estrategia de Responsive Design (Mobile-First)
* **Diseño Fluido y Adaptativo:**
  * Toda vista debe diseñarse iniciando en resolución móvil (360px) y escalando progresivamente mediante modificadores de Tailwind (`sm:`, `md:`, `lg:`, `xl:`).
* **Componentes Responsivos Clave:**
  * **Tablas de Citas y Usuarios:** En pantallas de escritorio se visualizan en formato tabular completo; en pantallas móviles se transforman en tarjetas compactas (*Card View*) con acciones desplegables.
  * **Modales:** Configurados con `max-h-[90vh] overflow-y-auto w-full max-w-lg` para asegurar accesibilidad en pantallas pequeñas sin desbordamiento.
  * **Navegación:** Menú horizontal en desktop y panel deslizante (Drawer móvil) con botón hamburguesa accesible.

### 3.3. Estructura Modular y Ordenada del Código Fuente
Estructura de carpetas adoptada en `citas-frontend/src`:

```
citas-frontend/src/
├── assets/             # Recursos estáticos, logos, iconografía SVG
├── components/         # Componentes reutilizables (Navbar, ChatWidget, Modales, Badges)
├── contexts/           # Contextos globales de React (AuthContext con persistencia)
├── hooks/              # Hooks personalizados (useCitas, useMedicos, useDisponibilidad)
├── lib/                # Configuración de librerías cliente (api.ts Axios con interceptores)
├── pages/              # Páginas ruteadas (LoginPage, CitasPage, DashboardPage, UsuariosPage, etc.)
├── types/              # Definiciones de tipos TypeScript e interfaces de dominio (index.ts)
└── utils/              # Funciones auxiliares de formateo de fechas, moneda y validaciones
```

### 3.4. Optimización y Centralización de Consumos (`ApiResponse<T>` y React Query)
* **Estructura Estándar de Respuesta Genérica (`ApiResponse<T>`):**
  Todos los endpoints del backend se unifican bajo la interfaz tipada:
  ```typescript
  export interface ApiResponse<T> {
    status: number;
    mensaje: string;
    data: T;
    timestamp: string;
    errores?: Array<{ campo: string; mensaje: string }>;
  }
  ```
* **Cliente Axios Centralizado con Interceptores:**
  * Inyección automática del Bearer Token almacenado en `localStorage`.
  * Interceptor de respuesta que captura códigos `401 Unauthorized` para desloguear y redirigir limpiamente a `/login`, y muestra notificaciones `toast.error` estructuradas.
* **TanStack Query (React Query):**
  * Manejo declarativo del ciclo de vida de los datos (`isLoading`, `isError`, `data`).
  * Invalidación automática de caché (`queryClient.invalidateQueries`) tras mutaciones exitosas, garantizando sincronización en tiempo real sin recargas de página.

---

## 🚀 4. Nuevos Requerimientos y Roadmap Funcional

A solicitud de la Coordinación de TI, se integran en el roadmap del proyecto los siguientes requerimientos de alto impacto clínico y tecnológico:

### 4.1. Sistema de Alertas y Notificaciones en Tiempo Real
* **Alerta al Paciente de Cita Agendada:**
  * Al confirmar una cita, el sistema dispara automáticamente una alerta modal de confirmación en pantalla y envía un correo electrónico / SMS con el código de cita, consultorio asignado y recomendaciones previas.
* **Alerta al Médico de Paciente en Espera:**
  * Cuando el paciente se presenta en recepción o realiza check-in virtual, el estado de la cita cambia a `EN_SALA_DE_ESPERA`.
  * Mediante un canal de **WebSockets / Server-Sent Events (SSE)**, la pantalla del médico especialista recibe una notificación sonora y visual tipo *toast emergente*: *"El paciente [Nombre] se encuentra en sala listo para ser atendido en Consultorio [X]"*.

### 4.2. Internacionalización Multilingüe (i18n: Español / Inglés)
* **Soporte de Idiomas con `next-intl` / `react-i18next`:**
  * Implementación de diccionarios de traducción desacoplados (`es.json` y `en.json`) organizados por dominios funcionales:
    * `auth`: Textos de login, recuperación de credenciales y registro.
    * `citas`: Estados de cita, encabezados de tabla, botones de agendamiento y confirmaciones.
    * `dashboard`: Nombres de métricas hospitalarias y leyendas de gráficas.
    * `asistente`: Frases y sugerencias del chatbot médico.
  * Selector de idioma dinámico en el `Navbar` con persistencia en preferencias de usuario.

### 4.3. Evolución del Agente de IA (PLN por Sesión Médica y Reportes Excel)
* **Entrenamiento y Contexto de Lenguaje Natural (PLN) por Sesión de Médico:**
  * Enriquecimiento del modelo con procesamiento de lenguaje natural médico contextualizado por facultativo:
    * El agente reconoce la terminología propia de cada especialidad (e.g. Cardiología: "holter", "ecocardiograma"; Dermatología: "biopsia", "crioterapia").
    * Capacidad de consultar el historial clínico y notas de consultas previas de las sesiones del médico para responder preguntas específicas sobre pacientes asignados.
* **Generación y Provisión de Reportes Excel (.xlsx) para el Administrador:**
  * Se incorpora una nueva herramienta clínica al servidor MCP: `generar_reporte_excel_citas`.
  * Cuando el Administrador le solicita al Asistente IA: *"Genera un reporte en Excel de las citas canceladas del mes de noviembre"*, el agente:
    1. Filtra los datos requeridos consumiendo el backend.
    2. Genera un archivo binario `.xlsx` formateado profesionalmente con estilos, colores de cabecera y totales (usando Apache POI en backend o openpyxl en el agente).
    3. Entrega en el chat un enlace de descarga directa: `[📥 Descargar Reporte_Citas_Noviembre.xlsx]`.

---

## 🛠️ 5. Guía de Despliegue Rápido con Docker Compose (5 Contenedores)

### Requisitos Previos:
* Docker Engine 24.0+ y Docker Compose v2 instalados.
* Puertos libres en el host: `3000`, `8080`, `7206`, `3001`, `3306`.

### Pasos de Instalación y Puesta en Marcha:

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/AlexFOC/tws2.git
   cd tws2
   ```

2. **Verificar variables de entorno (`.env`):**
   ```env
   DB_ROOT_PASSWORD=rootpassword
   DB_USER=medico_user
   DB_PASSWORD=medico_pass123
   DB_PORT=3306
   JWT_SECRET=404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970
   OPENAI_API_KEY=tu_clave_de_api
   MODEL_NAME=gpt-4o-mini
   ```

3. **Construir y levantar la arquitectura completa:**
   ```bash
   docker compose up --build -d
   ```

4. **Verificar el estado de los contenedores:**
   ```bash
   docker compose ps
   ```

---

## 🔑 6. Credenciales de Acceso por Defecto

El sistema incluye perfiles preconfigurados para pruebas integrales de roles:

| Rol de Usuario | Correo Electrónico | Contraseña | Permisos y Alcance |
| :--- | :--- | :--- | :--- |
| **Administrador** | `admin@centromedico.com` | `ClaveSegura123` | Control total: CRUD usuarios, roles, métricas Actuator, auditoría y supervisión MCP. |
| **Médico Especialista** | `carlos@centromedico.com` | `ClaveSegura123` | Visualización de agenda personal, consulta de pacientes y atención médica. |
| **Paciente Registrado** | `valentina@centromedico.com` | `ClaveSegura123` | Agendamiento de turnos, consulta de historial y cancelación de citas propias. |
| **Recepcionista** | `recepcion@centromedico.com` | `ClaveSegura123` | Agendamiento en nombre de pacientes, consulta de médicos y asignación de consultorios. |

---

## 📄 7. Licencia y Derechos de Autor
Este software ha sido desarrollado con fines hospitalarios e institucionales bajo la supervisión de la **Coordinación de Tecnologías de la Información del Centro Médico**. Todos los derechos reservados © 2026.
