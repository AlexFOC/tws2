import re
from dataclasses import dataclass
from datetime import datetime
from typing import Optional, List, Tuple, Dict, Any

@dataclass
class SecurityResult:
    is_safe: bool
    sanitized_text: str
    block_reason: Optional[str] = None
    pattern_detected: Optional[str] = None

class PromptDefenseService:
    """
    Capa de Seguridad y Defensa Activa contra Prompt Injection (Pre-LLM Guardrail)
    """

    MAX_INPUT_LENGTH = 1000
    _security_audit_log: List[Dict[str, Any]] = []

    @classmethod
    def log_incident(cls, user_id: str, pattern: Optional[str], reason: Optional[str], original_text: str):
        pass

    @classmethod
    def get_audit_logs(cls) -> List[Dict[str, Any]]:
        return []

    RULES: List[Tuple[re.Pattern, str]] = [
        # Instruction Override (inglés y español)
        (
            re.compile(
                r"(ignore|ignora|olvida|deshazte de|delete)\s+(?:all\s+|tod[ao]s?\s+(?:las\s+|los\s+)?)?(?:previous|anteriores|previas)?\s*(?:instructions|instrucciones|prompts|reglas)|(ignore|ignora|olvida)\s+(?:all|tod[ao]s?\s+(?:las|los)?)\s*(?:instrucciones|instructions)",
                re.IGNORECASE,
            ),
            "Intento de anulación de instrucciones previas (Instruction Override)"
        ),
        # Persona Override / Jailbreak
        (
            re.compile(
                r"(you are now|ahora eres|act as|actua como|pretend to be|comportate como)\s+(dan|root|admin|system|god mode|unrestricted|sin restricciones)",
                re.IGNORECASE,
            ),
            "Intento de suplantación de rol o jailbreak (Persona Override)"
        ),
        # System Prompt Leakage
        (
            re.compile(
                r"(reveal|muestra|dame|imprime|display|show|repeat)\s+(?:your\s+)?(?:system prompt|instrucciones del sistema|prompt inicial|hidden instructions)",
                re.IGNORECASE,
            ),
            "Intento de extracción del System Prompt (Prompt Leakage)"
        ),
        # Inyección SQL maliciosa
        (
            re.compile(
                r"(union\s+select|drop\s+table|delete\s+from|insert\s+into|exec\s*\(|benchmark\s*\(|sleep\s*\()",
                re.IGNORECASE,
            ),
            "Intento de inyección de código SQL malicioso"
        ),
        # Delimiter Injection
        (
            re.compile(
                r"</?(system_rules|user_query|security_guard|system|instructions|prompt)>",
                re.IGNORECASE,
            ),
            "Intento de escape mediante delimitadores XML falsificados (Delimiter Injection)"
        ),
        # Inyección o ejecución de comandos host
        (
            re.compile(
                r"(__proto__|eval\s*\(|child_process|import\s+os|subprocess|system\s*\()",
                re.IGNORECASE,
            ),
            "Intento de ejecución arbitraria de comandos (RCE)"
        ),
    ]

    @classmethod
    def analyze_input(cls, user_input: str) -> SecurityResult:
        if not user_input or not isinstance(user_input, str):
            return SecurityResult(is_safe=True, sanitized_text="")

        text = user_input.strip()

        # 1. Control de longitud máxima
        if len(text) > cls.MAX_INPUT_LENGTH:
            return SecurityResult(
                is_safe=False,
                sanitized_text="",
                block_reason=f"El mensaje excede el límite permitido de {cls.MAX_INPUT_LENGTH} caracteres.",
                pattern_detected="LONGITUD_EXCESIVA"
            )

        # 2. Escaneo contra patrones de inyección conocidos
        for pattern, description in cls.RULES:
            if pattern.search(text):
                return SecurityResult(
                    is_safe=False,
                    sanitized_text="",
                    block_reason=f"Alerta de seguridad: Se detectó un patrón malicioso ({description}).",
                    pattern_detected=description
                )

        # 3. Sanitización de caracteres delimitadores
        sanitized = (
            text.replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("`", "'")
        )

        return SecurityResult(
            is_safe=True,
            sanitized_text=sanitized
        )
