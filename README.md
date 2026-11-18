# 🏥 Sistema de Agendamiento de Citas — Centro Médico
> Solución empresarial integral con arquitectura de microservicios contenerizada en 4 imágenes Docker, API REST en Spring Boot (Java 21), cliente web en React, base de datos MySQL con auditoría forense, y Agente Inteligente con Model Context Protocol (MCP) protegido contra Prompt Injection.

---

## 🏗️ Arquitectura del Sistema (4 Contenedores Docker)

```mermaid
flowchart TB
    subgraph ClientLayer["Navegador Web"]
        User["Usuario / Paciente / Médico / Administrador"]
    end

    subgraph DockerCompose["Entorno Docker Compose (4 Imágenes)"]
        subgraph C1["1. citas-frontend (Puerto 80 / 3000)"]
            React["React 19 + TypeScript + Vite + Tailwind CSS"]
            Nginx["Nginx Reverse Proxy & Static Server"]
            ChatUI["Interfaz de Chatbot Integrada"]
        end

        subgraph C2["2. citas-backend (Puerto 8080)"]
            SpringBoot["Spring Boot 3.4.2 (Java 21)"]
            Security["Spring Security 6 + JWT (RBAC)"]
            BusinessServices["CitaService / MedicoService / PacienteService"]
            GlobalErrors["GlobalExceptionHandler (RFC 7807)"]
            Auditing["JPA Auditing + Bitácora Inmutable"]
            Dashboard["Módulo de Métricas y KPIs"]
        end

        subgraph C3["3. citas-mcp-agent (Puerto 3001)"]
            MCPServer["Servidor MCP Oficial (@modelcontextprotocol/sdk)"]
            MCPTools["Tools: buscar_medicos, agendar_cita, etc."]
            AgentEngine["Orquestador Inteligente del Chatbot"]
            PromptShield["Defensa Activa Anti-Prompt Injection"]
        end

        subgraph C4["4. citas-db (Puerto 3306)"]
            MySQL[("MySQL 8.0 Oficial\nVolumen Persistente + Init Script")]
        end
    end

    User -->|HTTP:80| Nginx
    Nginx -->|SPA Routing| React
    Nginx -->|/api/chat| AgentEngine
    Nginx -->|/api/*| SpringBoot
    AgentEngine -->|MCP Protocol / REST| SpringBoot
    SpringBoot -->|JDBC / HikariCP| MySQL
```

---

## ✨ Características Principales

### 1. Backend Robusto (Spring Boot 3.4 / Java 21)
- **CRUD Completo:** Pacientes, Médicos, Especialidades, Horarios de Atención y Citas Médicas.
- **Control de Concurrencia y Anti-Double Booking:** 
  - Bloqueo optimista (`@Version Long version`) en `CitaMedica`.
  - Validación algorítmica previa de solapamiento en `CitaMedicaRepository` (`existsSolapamientoCitaMedico` y `existsSolapamientoCitaPaciente`).
- **Seguridad RBAC con JWT:**
  - Roles: `ROLE_ADMIN`, `ROLE_MEDICO`, `ROLE_PACIENTE`, `ROLE_RECEPCIONISTA`.
  - Contraseñas con hashing seguro `BCryptPasswordEncoder`.
  - Tokens firmados con algoritmo HMAC-SHA256 (`io.jsonwebtoken 0.12.6`).
- **Manejo Global de Excepciones:**
  - `@RestControllerAdvice` estandarizado bajo el formato **RFC 7807 (Problem Details)** con desglose detallado de errores por campo.
- **Auditoría Forense Dual:**
  - `@CreatedBy`, `@CreatedDate`, `@LastModifiedDate` automáticos en todas las entidades.
  - Tabla inmutable `auditoria_citas` que registra fecha, usuario, rol, IP origen, transición de estados y motivo de cambio.
- **Dashboard de Métricas:**
  - KPIs en tiempo real (citas hoy, pendientes, atendidas, canceladas).
  - Tasas de ocupación y cancelación mensual.
  - Citas agrupadas por especialidad, top médicos más solicitados y mapa de calor por horas pico.

### 2. Frontend Moderno (React + Vite + TypeScript)
- **UI/UX con Tailwind CSS:** Interfaz adaptable a móviles, tablets y monitores.
- **Vistas Especializadas:**
  - **Dashboard:** 8 cards de KPI, gráficos de líneas (tendencia 30 días), gráficos de dona (especialidades), gráficos de barra (horas pico) y ranking de médicos (Recharts).
  - **Módulo de Citas:** Filtrado por estado, modal para agendar con selección dinámica de turnos libres calculados en tiempo real, y cancelación con motivo.
  - **Catálogo de Médicos:** Búsqueda en tiempo real por nombre, colegiatura o especialidad.
  - **Directorio de Pacientes:** Historiales clínicos y datos de contacto.
  - **Bitácora de Auditoría:** Visor cronológico forense para administradores.
  - **Chatbot Asistente:** Chat conversacional conectado al agente MCP.

### 3. Servidor y Agente MCP (Model Context Protocol)
- **Estándar MCP Oficial:** Implementado sobre `@modelcontextprotocol/sdk`.
- **Tools Expuestas:**
  - `buscar_medicos`: Filtra por especialidad y nombre.
  - `consultar_disponibilidad`: Calcula turnos disponibles por fecha (`YYYY-MM-DD`).
  - `agendar_cita`: Reserva formal de citas.
  - `cancelar_cita`: Cancelación motivada.
  - `consultar_citas_paciente`: Historial del paciente.
  - `obtener_metricas_dashboard`: KPIs operativos.
- **🛡️ Defensa Multicapa contra Prompt Injection:**
  1. **Pre-LLM Guardrail:** Detección de patrones de jailbreak (`ignore previous instructions`, `system override`, `you are now root`, etc.).
  2. **Delimitación Rígida:** Envoltura con barreras XML (`<system_rules>`, `<medical_context>`, `<user_query>`) que impiden que el LLM confunda datos de usuario con órdenes de control.
  3. **Tipado Estricto Zod:** Ninguna Tool acepta SQL o comandos libres; todos los parámetros están fuertemente tipados.
  4. **Aislamiento de Privilegios:** El agente no tiene acceso directo a la base de datos, únicamente consume endpoints autorizados.

---

## 🚀 Despliegue Rápido con Docker Compose (4 Imágenes)

### Requisitos Previos:
- Docker y Docker Compose instalados.

### 1. Clonar el repositorio y configurar variables de entorno:
```bash
git clone https://github.com/tu-usuario/citas-centro-medico.git
cd citas-centro-medico
cp .env.example .env
```

### 2. Construir y levantar los 4 contenedores:
```bash
docker compose up --build -d
```

### 3. Verificar estado de los contenedores:
```bash
docker compose ps
```

| Contenedor | Imagen | Puerto Host | Descripción |
| :--- | :--- | :--- | :--- |
| `citas-frontend` | `citas-frontend:latest` | `http://localhost` o `:3000` | Aplicación Web React en Nginx |
| `citas-backend` | `citas-backend:latest` | `http://localhost:8080` | API REST Spring Boot Java 21 |
| `citas-mcp-agent` | `citas-mcp-agent:latest` | `http://localhost:3001` | Servidor MCP y Agente Inteligente |
| `citas-db` | `mysql:8.0` | `localhost:3306` | Base de datos MySQL con persistencia |

---

## 🧪 Ejecución de Pruebas Automatizadas

### Backend (Gradle):
```bash
cd citas-backend
./gradlew test
```
*Pruebas incluidas:*
- `AuthControllerIntegrationTest`: Registro, login JWT, rechazo de emails inválidos (Bean Validation) y bloqueo 401.
- `CitaServiceIntegrationTest`: Agendamiento, prevención de double-booking (HTTP 409), cancelación, atención con diagnóstico y registro en auditoría forense.

### Frontend (TypeScript / Vite):
```bash
cd citas-frontend
npm run build
```

### Agente MCP (TypeScript):
```bash
cd citas-mcp-agent
npm run build
```

---

## 👥 Credenciales de Prueba por Defecto

| Rol | Correo Electrónico | Contraseña |
| :--- | :--- | :--- |
| **Administrador** | `admin@centromedico.com` | `ClaveSegura123` |
| **Médico** | *(Auto-registrable desde la vista de registro)* | `ClaveSegura123` |
| **Paciente** | *(Auto-registrable desde la vista de registro)* | `ClaveSegura123` |

---

## 📄 Licencia
Este proyecto fue desarrollado bajo la licencia MIT.
