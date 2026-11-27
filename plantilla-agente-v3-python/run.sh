#!/usr/bin/env bash
# =========================================================================
# SCRIPT DE EJECUCIÓN - PLANTILLA AGENTE V3 EN PYTHON
# =========================================================================

cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

# Cargar variables de entorno si existe .env
if [ -f .env ]; then
  export $(grep -v '^#' .env | xargs)
fi

PORT="${PORT:-8014}"
HOST="${HOST:-0.0.0.0}"

echo "🚀 Iniciando Agente V3 en http://$HOST:$PORT..."

# Comprobar si existe entorno virtual local
if [ -d "venv" ]; then
  source venv/bin/activate
elif [ -d ".venv" ]; then
  source .venv/bin/activate
fi

python api_server.py
