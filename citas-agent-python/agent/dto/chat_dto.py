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
    Compatible con multicanal (WhatsApp, Web, App Móvil) y con el Frontend React.
    """
    id: Optional[str] = Field("1", description="Identificador único del usuario o hilo de conversación")
    message: Optional[str] = Field(None, description="Texto enviado por el usuario")
    
    # Compatibilidad con campos del frontend React
    mensaje: Optional[str] = Field(None, description="Alias para message")
    usuarioId: Optional[Any] = Field(None, description="Alias para id")
    rol: Optional[str] = Field(None, description="Rol del usuario autenticado (ROLE_PACIENTE, ROLE_ADMIN, etc.)")
    
    user_name: Optional[str] = Field(None, description="Nombre del usuario si ya es conocido")
    platform: Optional[str] = Field("web", description="Canal de origen (whatsapp, web, etc.)")
    buttonId: Optional[str] = Field(None, description="Identificador de botón interactivo pulsado")
    context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Metadata o variables de contexto")
    attachments: Optional[List[Attachment]] = Field(default_factory=list, description="Archivos adjuntos")

    def get_effective_message(self) -> str:
        return (self.message or self.mensaje or "").strip()

    def get_effective_user_id(self) -> str:
        if self.usuarioId is not None and str(self.usuarioId).strip():
            return str(self.usuarioId)
        if self.context:
            if self.context.get("user_id"):
                return str(self.context.get("user_id"))
            if self.context.get("usuario_id"):
                return str(self.context.get("usuario_id"))
        return str(self.id if self.id and self.id != "1" else (self.usuarioId or self.id or "1"))

    def get_effective_role(self) -> str:
        """
        Retorna el rol normalizado del usuario (ROLE_ADMIN, ROLE_MEDICO o ROLE_PACIENTE).
        Por defecto es ROLE_PACIENTE para máxima seguridad (principio de mínimo privilegio).
        """
        raw_role = str(self.rol or "").strip().upper()
        if not raw_role and self.context:
            raw_role = str(self.context.get("rol") or self.context.get("role") or "").strip().upper()

        if "ADMIN" in raw_role:
            return "ROLE_ADMIN"
        elif "MEDIC" in raw_role or "DOCTOR" in raw_role:
            return "ROLE_MEDICO"
        return "ROLE_PACIENTE"


class ChatResponse(BaseModel):
    """
    Estructura de salida estándar generada por el agente.
    """
    reply: str = Field(..., description="Texto de respuesta generado por el agente")
    respuesta: Optional[str] = Field(None, description="Alias de reply para el frontend React")
    intencion: Optional[str] = Field(None, description="Intención detectada en el flujo")
    redirect_to_asesor: bool = Field(False, description="True si la conversación debe escalarse a un recepcionista humano")
    herramientaEjecutada: Optional[str] = Field(None, description="Nombre de la herramienta MCP invocada")
    resultadoHerramienta: Optional[Any] = Field(None, description="Resultado estructurado de la herramienta")
    bloqueadoPorSeguridad: bool = Field(False, description="True si la solicitud fue bloqueada por el Guardrail de Prompt Injection")
    context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Contexto actualizado de la sesión")

    def model_post_init(self, __context):
        if not self.respuesta:
            self.respuesta = self.reply
