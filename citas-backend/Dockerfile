# ============================================================================
# Etapa 1: Compilación de la aplicación con Gradle y JDK 21
# ============================================================================
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

# Copiar archivos de configuración de Gradle para aprovechar la caché de capas
COPY gradlew .
COPY gradle gradle
COPY build.gradle settings.gradle ./

# Otorgar permisos de ejecución al wrapper
RUN chmod +x gradlew

# Descargar dependencias
RUN ./gradlew dependencies --no-daemon || true

# Copiar el código fuente y compilar el JAR omitiendo tests
COPY src src
RUN ./gradlew bootJar -x test --no-daemon

# ============================================================================
# Etapa 2: Imagen final de ejecución ligera (JRE 21)
# ============================================================================
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Crear usuario sin privilegios por seguridad
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Instalar curl para healthcheck
RUN apk add --no-cache curl

# Copiar el JAR generado desde la etapa de construcción
COPY --from=builder /app/build/libs/*.jar app.jar

# Cambiar permisos al usuario no root
RUN chown -R appuser:appgroup /app
USER appuser

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD sh -c "curl -f http://localhost:${PORT:-8080}/api/v1/especialidades || exit 1"

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
