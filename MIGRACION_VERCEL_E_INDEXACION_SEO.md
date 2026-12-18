# Documentación Técnica: Migración a Vercel e Indexación SEO

**Proyecto:** DocDoc Citasweb  
**Ubicación:** Cuenca, Ecuador (`Quinuas y Angas, 010101`)  
**URL de producción:** https://tws2-nine.vercel.app/  
**Fecha de finalización:** 17–18 de diciembre de 2026  

---

## 1. Arquitectura y despliegue

### Frontend (`citas-frontend`)
- Migrado desde Cloudflare Pages (`tws2.pages.dev`) hacia **Vercel** (`https://tws2-nine.vercel.app/`, proyecto `ucacue1/tws2`, despliegue en estado `Ready` sobre rama `main`, commit `c068957`).
- Configuración de enrutamiento SPA en `citas-frontend/vercel.json` (`rewrites` de `/(.*)` hacia `/index.html`) para evitar errores `404` al recargar rutas internas como `/login` o `/registro` con `F5`.

![Vista general de despliegue en Vercel](docs/seo-capturas/01_vercel_overview.png)

### Backend, MCP y Agente IA (Render)
- **`citas-backend`** (`https://citas-backend-pf7c.onrender.com`, servicio `srv-dcco9c7avr4c739lorug`, Docker Free en Virginia): variable `CORS_ALLOWED_ORIGINS` configurada para aceptar peticiones desde `https://tws2-nine.vercel.app` (junto con `http://localhost:*` y `https://*.vercel.app`).
- **`citas-agent-python`** (`https://citas-agent-python.onrender.com`, Docker Free en Virginia): verificado en producción, con políticas CORS habilitadas por patrón regex (`https?://.*`).
- **`citas-service-mcp`** (`https://citas-service-mcp.onrender.com`, Docker Free en Virginia): sin cambios en su interfaz, manteniendo comunicación interna SSE con el agente IA.

![Servicios activos en Render](docs/seo-capturas/02_render_servicios.png)

![Configuración y estado Live de citas-backend en Render](docs/seo-capturas/03_render_citas_backend.png)

![Aplicación DocDoc Citasweb en producción conectada al backend](docs/seo-capturas/08_app_dashboard.png)

### Limpieza de hosting anterior
- Proyecto antiguo `tws2` en Cloudflare Pages (`tws2.pages.dev`) eliminado para evitar contenido duplicado en buscadores.

---

## 2. Preparación SEO en el código (`citas-frontend`)

### `citas-frontend/index.html`
- **Verificación de Google Search Console:** actualizada la meta etiqueta para el dominio de Vercel:
  ```html
  <meta name="google-site-verification" content="88Da2LPwsNDG_gxKD8QS2lO9d7sV3SqeNntLVXXmYvc" />
  ```
- **URL canónica:** `<link rel="canonical" href="https://tws2-nine.vercel.app/" />`.
- **Metadatos y Open Graph:** `<title>DocDoc Citasweb | Reserva de Citas Médicas Online en Cuenca</title>`, `<meta name="description">`, `<meta name="robots" content="index, follow" />` y etiquetas `og:type`, `og:locale` (`es_EC`), `og:site_name`, `og:title`, `og:description`, `og:url`.
- **Marcado estructurado JSON-LD (`@graph`):**
  - `@type: "MedicalClinic"` con nombre `DocDoc Citasweb`, URL `https://tws2-nine.vercel.app/`, especialidades médicas (`Cardiology`, `Pediatrics`, `Dermatology`, `GeneralPractice`, `Orthopedic`) y dirección física en `Quinuas y Angas`, Cuenca `010101`, `EC`.
  - `@type: "FAQPage"` con preguntas y respuestas alineadas con la portada (`¿Qué es DocDoc Citasweb?`, `¿Qué servicios ofrece DocDoc Citasweb?`, `¿Cómo agendar una cita en DocDoc Citasweb?`).
- **Respaldo estático en `#root`:** bloque `<main>` con `<h1>`, `<h2>`, lista de servicios y pasos de agendamiento dentro de `<div id="root">` (React lo sustituye al montar en navegador, pero permite lectura completa en analizadores HTML sin JavaScript).

### `citas-frontend/public/robots.txt` y `citas-frontend/public/sitemap.xml`
- Actualizados en el commit `112e2e6` para referenciar exclusivamente `https://tws2-nine.vercel.app/` (`/`, `/login`, `/registro` y `Sitemap: https://tws2-nine.vercel.app/sitemap.xml`), eliminando toda referencia a `tws2.pages.dev`.

### Contenido público indexable en `citas-frontend/src/pages/LoginPage.tsx`
- Se rediseñó la portada inicial (`/`) manteniendo el formulario de acceso e integrando:
  - Un único `<h1>` (*DocDoc Citasweb — Reserva de Citas Médicas Online en Cuenca*) y tarjetas resumen (*Reservas 24/7*, *Asistente Médico IA*, *Gestión de Turnos*).
  - Sección visible de preguntas frecuentes con encabezados `<h2>` / `<h3>`: **¿Qué es DocDoc Citasweb?**, **¿Qué servicios ofrece?** (consulta general y especialidades, reservas 24/7, gestión de turnos/calendario `.ics`, Asistente IA) y **¿Cómo agendar una cita?** (pasos 1, 2 y 3).
  - Pie de página con la dirección en Cuenca, Ecuador.

*(Commits asociados en `main`: `112e2e6`, `73ce9e3` y `c068957`).*

---

## 3. Google Search Console (Google)

- **Alta de propiedad:** añadida la propiedad por prefijo de URL `https://tws2-nine.vercel.app/`.
- **Verificación:** completada mediante el método **Etiqueta HTML** leyendo el `<meta name="google-site-verification">` desplegado en Vercel.
- **Sitemap enviado:** `/sitemap.xml` (`https://tws2-nine.vercel.app/sitemap.xml`), enviado el `16 dic 2026`, última lectura el `17 dic 2026`, estado **`Correcto`** (verde) con **3 páginas descubiertas**.
- **Inspección e indexación:** aunque inicialmente apareció el límite temporal de *"Cuota superada"* en el botón manual de solicitud, Google rastreó la URL automáticamente a través del sitemap.
- **Estado final comprobado (`18 dic 2026`):**
  - **La URL está en Google**
  - **Indexación de páginas:** *La página está indexada*
  - **HTTPS:** *La página se sirve a través de HTTPS*
- **Limpieza:** eliminada la propiedad antigua `https://tws2.pages.dev/`.

![Google Search Console - Inspección de URLs indexada](docs/seo-capturas/04_gsc_inspeccion.png)

![Google Search Console - Sitemap correcto con 3 páginas descubiertas](docs/seo-capturas/05_gsc_sitemaps.png)

---

## 4. Bing Webmaster Tools (Bing)

- **Importación:** propiedad `https://tws2-nine.vercel.app/` importada directamente desde Google Search Console.
- **Estado en Índice de Bing (`18 dic 2026`):** *Detectada, pero no rastreada* (detectada el `16 Dec 2026`, estado normal en cola de rastreo tras envío reciente; Bing completará la indexación automáticamente).
- **Prueba técnica en *URL en directo* (capturada hoy `10:13`):**
  - **La URL puede ser indexada por Bing.**
  - **2 tipos de marcado encontrados** (`MedicalClinic` y `FAQPage`).
  - Se resolvió el error previo de falta de `<h1>` al moverlo dentro de `#root`. *(Nota observada en la prueba en vivo tras el commit `c068957`: Bing reportó 1 aviso por longitud de la etiqueta `<meta name="description">`, actualmente de 173 caracteres; acortarla por debajo de 160 caracteres lo deja en 0 avisos).*
- **Limpieza:** eliminado el sitio anterior `tws2.pages.dev`.

![Bing Webmaster Tools - Índice de Bing (Detectada, pero no rastreada)](docs/seo-capturas/06_bing_url_inspection.png)

![Bing Webmaster Tools - URL en directo indexable por Bing](docs/seo-capturas/07_bing_url_en_directo.jpg)

---

## 5. Perfiles locales y sincronización

- **Google Business Profile (`DocDoc Citasweb`):**
  - Categoría visible: *Asesor médico en Cuenca*.
  - Dirección: `Quinuas y Angas, 010101 Cuenca`.
  - Horario: *Abierto las 24 horas*.
  - URL del sitio web actualizada a `https://tws2-nine.vercel.app/`.
- **Bing Places for Business:**
  - Sincronizado directamente desde Google mediante **Sync** (*Synced with Google*) apuntando a `https://tws2-nine.vercel.app/`.
  - Estado reportado tras la sincronización: *Pending publish* (tiempo estimado de publicación en Bing Maps: 7–12 días, con notificación por correo).

![Google Business Profile activo para DocDoc Citasweb en Cuenca](docs/seo-capturas/09_google_gbp.png)

---

## 6. Comprobación y mantenimiento

- No se requieren más cambios obligatorios de infraestructura ni volver a pulsar botones de indexación manual.
- Consultas recomendadas para verificar presencia en buscadores sin colisión con otras marcas llamadas *DocDoc*:
  - **`site:tws2-nine.vercel.app`** — Muestra directamente las URLs indexadas en Google o Bing (verificada en vivo el `18 dic 2026` devolviendo `DocDoc Citasweb | Reserva de Citas Médicas Online en ...` bajo `https://tws2-nine.vercel.app`).
  - **`"DocDoc Citasweb"`** o **`"DocDoc Citasweb" Cuenca`** — Filtra coincidencias exactas de marca y evita mezcla con plataformas externas (`doc-doc.com`, `docdoc.mx`).
- Conforme los bots vuelvan a rastrear el HTML actualizado del commit `c068957`, tanto los fragmentos descriptivos de búsqueda como las respuestas generadas por IA incorporarán el bloque visible de preguntas frecuentes y servicios.

![Resultado en vivo de site:tws2-nine.vercel.app en Google](docs/seo-capturas/10_google_site_indexado.png)
