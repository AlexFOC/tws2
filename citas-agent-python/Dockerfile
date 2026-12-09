# =========================================================================
# DOCKERFILE - AGENTE V3 (PYTHON + FASTAPI + LANGGRAPH + CLIENTE MCP)
# =========================================================================

FROM python:3.11-slim

# Evitar escritura de bytecode, habilitar logs y contener memoria ONNX en contenedores de 512MB
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV OMP_NUM_THREADS=1
ENV OPENBLAS_NUM_THREADS=1
ENV MALLOC_ARENA_MAX=2

WORKDIR /app

# Instalar dependencias del sistema necesarias
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Instalar dependencias de Python
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiar el código fuente
COPY . .

# Exponer el puerto del agente
EXPOSE 3001

ENV PORT=3001
ENV HOST=0.0.0.0
ENV MCP_SERVER_URL=http://citas-service-mcp:7206/mcp/sse
ENV BACKEND_URL=http://citas-backend:8080/api/v1

CMD ["python", "api_server.py"]
