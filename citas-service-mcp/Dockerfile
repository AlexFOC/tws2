# =========================================================================
# DOCKERFILE - SERVIDOR MCP CENTRO MÉDICO (SPRING BOOT + SPRING AI)
# =========================================================================

# 1. Fase de Compilación
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Copia de definición de dependencias y código fuente
COPY pom.xml .
COPY src ./src

# Compilación empaquetando el .jar sin ejecutar tests
RUN mvn clean package -DskipTests

# 2. Fase de Ejecución Liviana
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app

# Copia del artefacto compilado
COPY --from=build /app/target/citas-service-mcp.jar app.jar

# Exposición del puerto MCP
EXPOSE 7206

# Variables de entorno por defecto
ENV PORT_MCP=7206
ENV BACKEND_API_URL=http://citas-backend:8080/api/v1

ENTRYPOINT ["java", "-jar", "app.jar"]
