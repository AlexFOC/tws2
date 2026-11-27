from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class Location(BaseModel):
    latitude: float
    longitude: float


class Attachment(BaseModel):
    type: str  # 'image', 'audio', 'document', 'location', etc.
    url: Optional[str] = None
    name: Optional[str] = None
    mimeType: Optional[str] = None
    location: Optional[Location] = None


class ChatRequest(BaseModel):
    """
    Estructura de entrada para la conversación.
    Compatible con multicanal (WhatsApp, Web, App Móvil).
    """
    id: str = Field(..., description="Identificador único del usuario o hilo de conversación (ej: teléfono)")
    message: Optional[str] = Field(None, description="Texto enviado por el usuario")
    user_name: Optional[str] = Field(None, description="Nombre del usuario si ya es conocido")
    platform: Optional[str] = Field("api", description="Canal de origen (whatsapp, web, etc.)")
    buttonId: Optional[str] = Field(None, description="Identificador del botón interactivo si el usuario pulsó uno")
    context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Metadata o variables de contexto del usuario")
    attachments: Optional[List[Attachment]] = Field(default_factory=list, description="Archivos adjuntos si los hubiera")


class ChatResponse(BaseModel):
    """
    Estructura de salida estándar generada por el agente.
    """
    reply: str = Field(..., description="Texto de respuesta generado por el agente")
    intencion: Optional[str] = Field(None, description="Intención detectada en el flujo")
    redirect_to_asesor: bool = Field(False, description="True si la conversación debe escalarse a un humano")
    context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Contexto actualizado de la sesión")
