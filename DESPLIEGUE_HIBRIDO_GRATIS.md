# Guía Paso a Paso: Despliegue Híbrido 100% Gratis (Sin Tarjeta)

Esta guía despliega los **6 componentes completos** del sistema sin recortar funcionalidades ni ingresar tarjetas de crédito.

| Servicio | Plataforma | Plan Free (Sin Tarjeta) | Límite clave |
| :--- | :--- | :--- | :--- |
| **1. Base de Datos (`citas-db`)** | **TiDB Cloud (Starter)** *(compatible MySQL)* | Free Plan ($0 permanente, **5 GiB**) | Puerto `4000` + TLS |
| **2. Redis Stack (`citas-redis`)** | **Redis Cloud (Essentials)** | Free 30 MB (**RediSearch + RedisJSON**) | 30 conexiones |
| **3. Backend (`citas-backend`)** | **Render** | Free Web Service (512 MB RAM) | `-Xmx300m` |
| **4. Servidor MCP (`citas-service-mcp`)** | **Render** | Free Web Service (512 MB RAM) | `-Xmx220m` |
| **5. Agente IA (`citas-agent-python`)** | **Koyeb** *(o Render)* | Eco Free (512 MB RAM) | `OMP_NUM_THREADS=1` |
| **6. Frontend (`citas-frontend`)** | **Cloudflare Pages** *(o Vercel)* | Free ilimitado | SPA `_redirects` |

---

## Paso 1: Crear Base de Datos compatible con MySQL en TiDB Cloud ($0 Permanente, Sin Tarjeta)
> Aiven retiró su plan gratuito de MySQL (ahora solo ofrece Developer desde \$5 con créditos temporales). **TiDB Cloud Starter** es 100% gratis, sin tarjeta y habla protocolo MySQL 8 estándar.

1. Ingresa a [tidbcloud.com](https://tidbcloud.com) y regístrate con GitHub o Google (**sin tarjeta**).
2. Clic en **Create Cluster** → selecciona **Starter (Free)** (`$0/month`) y la región más cercana (ej. `AWS us-east-1`).
3. Haz clic en **Connect** → genera la contraseña (**Generate Password**) y anota:
   - **Host:** `gateway01.us-east-1.prod.aws.tidbcloud.com` (similar)
   - **Port:** `4000`
   - **Database:** `test` (o crea `centro_medico_db`)
   - **User:** `<tu-usuario-prefix>.root`
   - **Password:** `<tu-password-generada>`
4. Construye tu `DB_URL` JDBC (una sola línea):
   ```text
   jdbc:mysql://<HOST>:4000/test?useSSL=true&requireSSL=true&enabledTLSProtocols=TLSv1.2,TLSv1.3&serverTimezone=UTC&allowPublicKeyRetrieval=true
   ```

---

## Paso 2: Crear Redis Stack con RediSearch en Redis Cloud (Sin Tarjeta)
> ⚠️ **No usar Upstash**: Upstash no soporta `FT.CREATE` / `FT.SEARCH` requeridos por `redis_cache_manager.py` y `langgraph-checkpoint-redis`.

1. Ingresa a [app.redislabs.com](https://app.redislabs.com) (Redis Cloud) y crea cuenta gratis.
2. **New subscription** → Plan **Essentials (Free 30 MB)**.
3. **Importante:** Al crear la base de datos selecciona los módulos **RediSearch** y **RedisJSON** (o **Redis Stack**).
4. Copia los datos del endpoint público (`<host>:<puerto>`) y la contraseña del usuario `default`.
5. Construye tu `REDIS_URL`:
   ```text
   redis://default:<PASSWORD>@<HOST>:<PUERTO>
   ```

---

## Paso 3: Desplegar `citas-backend` en Render
1. Ve a [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** → conecta tu repo de GitHub `AlexFOC/tws2`.
2. Configura:
   - **Name:** `citas-backend`
   - **Language / Runtime:** `Docker`
   - **Root Directory:** *(dejar vacío)*
   - **Dockerfile Path:** `./citas-backend/Dockerfile`
   - **Docker Build Context Directory:** `./citas-backend`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/api/v1/especialidades`
3. Agrega las **Environment Variables**:
   - `PORT`: `8080`
   - `JAVA_TOOL_OPTIONS`: `-Xms96m -Xmx300m -XX:+UseSerialGC -Duser.timezone=America/Guayaquil`
   - `DB_POOL_SIZE`: `5`
   - `DB_URL`: *(tu cadena JDBC de TiDB Cloud del Paso 1)*
   - `DB_USERNAME`: `<tu-usuario-prefix>.root` *(el User de TiDB Cloud)*
   - `DB_PASSWORD`: *(tu password generada en TiDB Cloud)*
   - `JWT_SECRET`: `404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970`
   - `CORS_ALLOWED_ORIGINS`: `http://localhost:*,https://*.pages.dev,https://*.vercel.app`
4. Despliega y copia la URL resultante (ej. `https://citas-backend-xxxx.onrender.com`).
5. *(Opcional recomendado)* Una vez que `citas-backend` muestre `Started CitasBackendApplication` en logs, abre **SQL Editor** en TiDB Cloud (sobre la base `test`) o conéctate con DBeaver / MySQL Workbench y ejecuta [docker/mysql/aiven_seed.sql](file:///c:/Users/Alex/Desktop/Tws2/docker/mysql/aiven_seed.sql) para cargar los 7 médicos y pacientes de prueba (`DataInitializer` ya crea admin + 1 médico + 1 paciente automáticamente).

---

## Paso 4: Desplegar `citas-service-mcp` en Render
1. En Render → **New +** → **Web Service** → mismo repo `AlexFOC/tws2`.
2. Configura:
   - **Name:** `citas-service-mcp`
   - **Runtime:** `Docker`
   - **Dockerfile Path:** `./citas-service-mcp/Dockerfile`
   - **Docker Build Context Directory:** `./citas-service-mcp`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/health`
3. Agrega las **Environment Variables**:
   - `PORT`: `7206`
   - `JAVA_TOOL_OPTIONS`: `-Xms96m -Xmx220m -XX:+UseSerialGC`
   - `BACKEND_API_URL`: `https://<tu-citas-backend>.onrender.com/api/v1`
4. Despliega y anota la URL (ej. `https://citas-service-mcp-xxxx.onrender.com`).

---

## Paso 5: Desplegar `citas-agent-python` en Koyeb (o Render Free)
1. Ve a [app.koyeb.com](https://app.koyeb.com) → **Create Service** → **GitHub** (`AlexFOC/tws2`) *(o créalo como 3er Web Service Docker en Render Free)*.
2. Configura:
   - **Builder:** `Dockerfile`
   - **Work directory / Context:** `citas-agent-python`
   - **Dockerfile location:** `citas-agent-python/Dockerfile`
   - **Instance:** `Eco / Free (512 MB RAM)`
   - **Port:** `3001` (Health check HTTP `/health`)
3. Agrega las **Environment Variables**:
   - `PORT`: `3001`
   - `TZ`: `America/Guayaquil`
   - `OMP_NUM_THREADS`: `1`
   - `OPENBLAS_NUM_THREADS`: `1`
   - `MALLOC_ARENA_MAX`: `2`
   - `REDIS_URL`: *(tu URI de Redis Cloud del Paso 2)*
   - `BACKEND_URL`: `https://<tu-citas-backend>.onrender.com/api/v1`
   - `MCP_SERVER_URL`: `https://<tu-citas-service-mcp>.onrender.com/mcp/sse`
   - `GEMINI_API_KEY`: `<tu-gemini-api-key>`
   - `GEMINI_MODEL`: `gemini-3.5-flash-lite`
   - `JWT_SECRET`: `404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970`
4. Despliega y verifica `https://<tu-agente>.koyeb.app/health`.

---

## Paso 6: Desplegar `citas-frontend` en Cloudflare Pages (Sin Tarjeta)
1. Ingresa a [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** (`AlexFOC/tws2`).
2. Configura el build:
   - **Root directory:** `citas-frontend`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. Agrega las **Environment Variables** (en Build & Production):
   - `VITE_API_URL`: `https://<tu-citas-backend>.onrender.com`
   - `VITE_AGENT_URL`: `https://<tu-agente>.koyeb.app`
4. Despliega. Al terminar tendrás tu URL pública `https://<tu-proyecto>.pages.dev`.
5. *(Opcional)* Si tu dominio `.pages.dev` fuera distinto o usas dominio propio, actualiza `CORS_ALLOWED_ORIGINS` en `citas-backend`.
