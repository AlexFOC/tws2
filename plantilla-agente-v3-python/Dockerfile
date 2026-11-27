# =========================================================================
# DOCKERFILE - AGENTE V3 (PYTHON + FASTAPI + LANGGRAPH)
# =========================================================================

FROM python:3.11-slim

# Evitar escritura de bytecode y habilitar buffer en logs
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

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
EXPOSE 8014

CMD ["python", "api_server.py"]
