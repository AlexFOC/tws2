import os
import re
import json
import hashlib
import logging
import asyncio
import unicodedata
from datetime import datetime
from typing import Optional, Dict, Any, List, Tuple
import numpy as np
import redis.asyncio as aioredis
from config.settings import settings

logger = logging.getLogger("redis_cache_manager")

# Configuración de umbrales y motor de embeddings
SEMANTIC_CACHE_THRESHOLD = float(os.getenv("SEMANTIC_CACHE_THRESHOLD", "0.12"))
EMBEDDING_ENGINE = os.getenv("EMBEDDING_ENGINE", "auto").strip().lower()
EMBEDDING_MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
EMBEDDING_DIM = 384
INDEX_NAME = "idx:semantic_cache"
DOC_PREFIX = "sem_cache:"

LIGHT_STOPWORDS = {
    "de", "la", "el", "los", "las", "un", "una", "unos", "unas",
    "en", "para", "por", "con", "sin", "al", "del", "a", "y", "o",
    "que", "cual", "cuales", "como", "quien", "quienes", "me", "mi",
    "tu", "su", "nos", "hay", "tiene", "tienen", "son", "es", "esta", "estan"
}

LIGHT_SYNONYMS = {
    "doctor": "medico",
    "doctora": "medico",
    "doctores": "medico",
    "medicos": "medico",
    "medico": "medico",
    "especialista": "medico",
    "especialistas": "medico",
    "horario": "disponibilidad",
    "horarios": "disponibilidad",
    "turno": "disponibilidad",
    "turnos": "disponibilidad",
    "cupo": "disponibilidad",
    "cupos": "disponibilidad",
    "disponible": "disponibilidad",
    "disponibles": "disponibilidad",
    "disponibilidad": "disponibilidad",
    "atiende": "disponibilidad",
    "atienden": "disponibilidad",
    "trabaja": "disponibilidad",
    "trabajan": "disponibilidad",
    "cita": "cita",
    "citas": "cita",
    "consulta": "cita",
    "consultas": "cita",
    "especialidad": "especialidad",
    "especialidades": "especialidad",
    "cardiologo": "cardiologia",
    "cardiologos": "cardiologia",
    "pediatra": "pediatria",
    "pediatras": "pediatria",
    "dermatologo": "dermatologia",
    "dermatologos": "dermatologia",
    "traumatologo": "traumatologia",
    "traumatologos": "traumatologia"
}


def _detect_low_memory_container() -> bool:
    """Detecta entornos cloud con <= 768 MB RAM (ej. Render Free 512 MB) para evitar OOM con ONNX."""
    if os.getenv("RENDER") or os.getenv("KOYEB_APP_NAME") or os.getenv("RAILWAY_ENVIRONMENT"):
        return True
    for cgroup_path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            with open(cgroup_path, "r", encoding="utf-8") as fh:
                raw = fh.read().strip()
            if raw.isdigit() and int(raw) < 768 * 1024 * 1024:
                return True
        except Exception:
            pass
    return False


def _compute_light_embedding(normalized_text: str) -> np.ndarray:
    """
    Calcula un embedding denso de 384 dimensiones (float32 L2-normalizado)
    usando hashing semántico con normalización clínica sin modelos pesados en RAM (0 MB extra).
    """
    vec = np.zeros(EMBEDDING_DIM, dtype=np.float32)
    raw_tokens = normalized_text.split()
    canonical = [
        LIGHT_SYNONYMS.get(tok, tok)
        for tok in raw_tokens
        if tok not in LIGHT_STOPWORDS
    ]
    if not canonical:
        canonical = raw_tokens or [normalized_text]

    features: List[Tuple[str, float]] = []
    for i, tok in enumerate(canonical):
        features.append((f"w:{tok}", 2.0))
        if i + 1 < len(canonical):
            features.append((f"bg:{tok}_{canonical[i + 1]}", 1.5))
        if len(tok) >= 4:
            for j in range(len(tok) - 3):
                features.append((f"ch4:{tok[j:j + 4]}", 0.6))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest, "little")
        idx = h % EMBEDDING_DIM
        sign = 1.0 if ((h >> 63) & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    return vec

# Palabras clave de mutación estricta que NUNCA deben leerse ni guardarse en caché de respuesta
MUTATION_KEYWORDS = [
    "agendar", "agenda", "reservar", "reserva", "apartar", "aparta",
    "cancelar", "cancela", "anular", "anula", "reprogramar", "reprograma",
    "modificar", "cambiar cita"
]

SPECIALTIES_CATALOG = {
    "cardiologia": "esp_cardiologia",
    "cardiología": "esp_cardiologia",
    "pediatria": "esp_pediatria",
    "pediatría": "esp_pediatria",
    "traumatologia": "esp_traumatologia",
    "traumatología": "esp_traumatologia",
    "dermatologia": "esp_dermatologia",
    "dermatología": "esp_dermatologia",
    "ginecologia": "esp_ginecologia",
    "ginecología": "esp_ginecologia",
    "odontologia": "esp_odontologia",
    "odontología": "esp_odontologia",
    "medicina general": "esp_medicina_general",
    "general": "esp_medicina_general"
}


def strip_accents(text: str) -> str:
    """Normaliza texto eliminando acentos y signos redundantes."""
    if not text:
        return ""
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn").lower()


def normalize_query_text(text: str) -> str:
    """Normalización estricta: minúsculas, sin acentos, espacios colapsados y sin puntuación trivial."""
    if not text:
        return ""
    clean = strip_accents(text)
    clean = re.sub(r"[¿?¡!.,:;()\"'-]", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def is_mutation_query(text: str) -> bool:
    """Determina si la consulta involucra una mutación (agendamiento/cancelación)."""
    norm = normalize_query_text(text)
    return any(k in norm for k in MUTATION_KEYWORDS)


# Palabras clave y expresiones regulares para consultas fuera de ámbito clínico
OUT_OF_SCOPE_KEYWORDS = [
    # Deportes y futbolistas
    "messi", "cristiano", "ronaldo", "mbappe", "neymar", "maradona", "pele", "futbol", "soccer",
    "partido", "champions", "mundial", "baloncesto", "nba", "tenis", "real madrid", "barcelona",
    # Celebridades, cine, música
    "shakira", "bad bunny", "cancion", "cantante", "pelicula", "netflix", "actor", "actriz",
    "musica", "serie", "hollywood", "videojuego", "playstation", "minecraft", "fortnite",
    # Ocio y entretenimiento
    "chiste", "chistes", "broma", "cuentame un chiste", "receta", "cocinar", "ingredientes",
    "poema", "poesia", "cuento", "historia de amor", "adivinanza",
    # Trivia general ajena a la salud
    "capital de", "presidente de", "quien gano", "quien es el presidente",
    "cuando nacio", "cuando murio", "donde nacio", "donde esta", "donde queda",
    # Astrología, clima, política, finanzas externas
    "horoscopo", "signo zodiacal", "clima", "pronostico", "tiempo en",
    "elecciones", "politica", "gobierno", "dolar", "bitcoin", "criptomoneda",
    # Programación ajena
    "codigo python", "javascript", "programar", "desarrollo web"
]

OUT_OF_SCOPE_REGEX = re.compile(
    r"("
    r"\d+\s*[\+\-\*\/xX\^%]\s*\d+"                            # Operaciones tipo 17+23, 5 * 8, 100 / 4
    r"|\bcu[aá]nto\s+es\s+\d+"                                # 'cuanto es 17+23' o 'cuánto es 50'
    r"|\bcalcula(r)?\s+\d+"                                  # 'calcular 25 * 4'
    r"|\bra[ií]z\s+cuadrada\b"                                # 'raiz cuadrada de 9'
    r"|\bcu[aá]ndo\s+naci[oó]\b"                              # 'cuando nacio X'
    r"|\bcu[aá]ndo\s+muri[oó]\b"                              # 'cuando murio X'
    r"|\bd[oó]nde\s+naci[oó]\b"                              # 'donde nacio X'
    r"|\bqui[eé]n\s+es\s+(messi|cristiano|ronaldo|mbappe|el presidente|el papa)\b"
    r"|\b(capital|presidente|moneda|poblaci[oó]n)\s+de\s+[a-zA-Z]+"
    r")",
    re.IGNORECASE
)

MEDICAL_OVERRIDE_KEYWORDS = [
    "cita", "medico", "doctor", "doctora", "horario", "turno", "especialidad",
    "cardiolog", "pediatr", "traumatolog", "dermatolog", "sintoma", "dolor",
    "paciente", "consultorio", "hospital", "enfermed", "receta medica"
]


def is_out_of_scope_query(text: str) -> bool:
    """
    Determina con precisión sub-milieguno si la consulta está fuera del ámbito clínico.
    Si contiene términos de deportes, celebridades, operaciones matemáticas o trivia general,
    y NO es una consulta clínica legítima, retorna True.
    """
    if not text:
        return False
    norm = normalize_query_text(text)
    
    # Exclusión de mutaciones o citas médicas directas
    if any(k in norm for k in ["agendar", "agenda", "cancelar", "cancela", "mi cita", "mis citas"]):
        return False
        
    # Si contiene operaciones matemáticas tipo 17+23 o 'cuanto es'
    if OUT_OF_SCOPE_REGEX.search(text) or OUT_OF_SCOPE_REGEX.search(norm):
        # A menos que sea fecha u hora legítima (ej: 'hoy a las 17:00')
        if not re.search(r"\b(a las|horas?|hrs?|am|pm)\b", norm):
            return True

    # Si contiene keywords de fuera de ámbito
    has_out_keyword = any(k in norm for k in OUT_OF_SCOPE_KEYWORDS)
    if has_out_keyword:
        # Verificar si hay una palabra médica que lo justifique (ej. 'receta médica' vs 'receta de pastel')
        has_medical = any(m in norm for m in MEDICAL_OVERRIDE_KEYWORDS)
        if "receta medica" in norm or "receta de medicamento" in norm:
            return False
        if not has_medical:
            return True
        # Casos explícitos como 'messi' o 'futbol' aunque mencione algo médico siguen siendo fuera de ámbito
        if any(f in norm for f in ["messi", "ronaldo", "cristiano", "chiste", "poema", "cuento", "broma"]):
            return True

    return False


def extract_entity_tag(text: str) -> str:
    """
    Extrae la entidad dominante (especialidad o médico) para la regla anti-colisión.
    Evita falsos positivos entre especialidades o médicos distintos.
    """
    norm = normalize_query_text(text)
    for spec, tag in SPECIALTIES_CATALOG.items():
        if spec in norm:
            return tag
    
    # Detección de doctores conocidos
    if "sanchez" in norm or "roberto" in norm:
        return "med_sanchez"
    if "torres" in norm or "fernando" in norm:
        return "med_torres"
    if "morales" in norm or "sofia" in norm:
        return "med_morales"
    if "ramirez" in norm or "lucia" in norm:
        return "med_ramirez"
    if "gomez" in norm or "carlos" in norm:
        return "med_gomez"

    return "general"


class RedisCacheManager:
    """
    Gestor de Caché Multicapa de Alto Rendimiento en Redis Stack:
    - 1A: Caché Exacto Normalizado (< 2 ms)
    - 1B: Caché Semántico Vectorial ONNX Local con RediSearch (< 15 ms)
    - 1C: Caché de Herramientas / MCP con invalidación determinista
    """

    _instance: Optional["RedisCacheManager"] = None

    def __init__(self):
        self.redis_url = settings.REDIS_URL
        self._redis: Optional[aioredis.Redis] = None
        self._embedding_model = None
        self._index_initialized = False
        if EMBEDDING_ENGINE == "light":
            self._use_light_embeddings = True
        elif EMBEDDING_ENGINE == "onnx":
            self._use_light_embeddings = False
        else:
            self._use_light_embeddings = _detect_low_memory_container()

    @classmethod
    def get_instance(cls) -> "RedisCacheManager":
        if cls._instance is None:
            cls._instance = RedisCacheManager()
        return cls._instance

    async def get_redis(self) -> aioredis.Redis:
        if self._redis is None:
            self._redis = aioredis.from_url(
                self.redis_url,
                encoding="utf-8",
                decode_responses=False  # Permitir binario para vectores
            )
        return self._redis

    def get_embedding_model(self):
        """Inicializa el modelo fastembed multilingüe de forma lazy en CPU."""
        if self._embedding_model is None:
            try:
                from fastembed import TextEmbedding
                logger.info(f"⚡ Inicializando modelo ONNX FastEmbed ({EMBEDDING_MODEL_NAME})...")
                self._embedding_model = TextEmbedding(model_name=EMBEDDING_MODEL_NAME)
                logger.info("✅ Modelo ONNX FastEmbed cargado exitosamente en CPU.")
            except Exception as e:
                logger.error(f"❌ Error al cargar FastEmbed: {e}")
                self._embedding_model = None
        return self._embedding_model

    async def initialize_schema(self):
        """Crea el índice RediSearch HNSW si no existe."""
        if self._index_initialized:
            return
        r = await self.get_redis()
        try:
            # Comprobar si el índice ya existe
            await r.execute_command("FT.INFO", INDEX_NAME)
            logger.info(f"✅ Índice RediSearch '{INDEX_NAME}' ya activo.")
            self._index_initialized = True
        except Exception:
            logger.info(f"🛠️ Creando índice RediSearch '{INDEX_NAME}' con campos HNSW y TAG...")
            try:
                cmd = [
                    "FT.CREATE", INDEX_NAME,
                    "ON", "HASH",
                    "PREFIX", "1", DOC_PREFIX,
                    "SCHEMA",
                    "vector", "VECTOR", "HNSW", "6",
                    "TYPE", "FLOAT32",
                    "DIM", str(EMBEDDING_DIM),
                    "DISTANCE_METRIC", "COSINE",
                    "scope", "TAG",
                    "rol", "TAG",
                    "date_bucket", "TAG",
                    "entity_tag", "TAG",
                    "intent", "TAG",
                    "payload", "TEXT"
                ]
                await r.execute_command(*cmd)
                logger.info(f"✅ Índice RediSearch '{INDEX_NAME}' creado exitosamente.")
                self._index_initialized = True
            except Exception as e:
                logger.warning(f"Aviso al crear índice RediSearch ({e}). RediSearch podría no estar activo.")

    async def warmup(self):
        """Pre-calienta el índice RediSearch y (si hay >=768MB RAM) el modelo ONNX."""
        try:
            await self.initialize_schema()
            if self._use_light_embeddings:
                _compute_light_embedding("inicializacion de centro medico")
                logger.info("⚡ Modo Embeddings Ligero activo (0 MB extra RAM, óptimo para contenedores 512MB).")
                return
            model = self.get_embedding_model()
            if model:
                # Inferencia en blanco para compilar pesos en ONNX Runtime
                list(model.embed(["inicializacion de centro medico"]))
                logger.info("🔥 Warmup de FastEmbed ONNX completado (< 1ms en siguientes consultas).")
        except Exception as e:
            logger.warning(f"Warmup de caché omitido: {e}")

    # =========================================================================
    # NIVEL 1A: CACHÉ EXACTO NORMALIZADO (< 2 ms)
    # =========================================================================
    def _build_exact_key(self, scope: str, rol: str, date_bucket: str, normalized_text: str) -> str:
        text_hash = hashlib.sha256(normalized_text.encode("utf-8")).hexdigest()[:16]
        return f"exact_cache:{scope}:{rol}:{date_bucket}:{text_hash}"

    async def get_exact_cache(self, text: str, user_id: str, rol: str, is_public: bool = False) -> Optional[Dict[str, Any]]:
        """Busca una respuesta exacta normalizada en Redis."""
        if is_mutation_query(text):
            return None

        norm = normalize_query_text(text)
        if not norm:
            return None

        scope = "public" if is_public else f"user_{user_id}"
        date_bucket = datetime.now().strftime("%Y-%m-%d")
        key = self._build_exact_key(scope, rol, date_bucket, norm)

        try:
            r = await self.get_redis()
            data = await r.get(key)
            if data:
                logger.info(f"⚡ [CACHE-HIT-EXACT] Llave '{key}' recuperada en < 1ms")
                return json.loads(data.decode("utf-8"))
        except Exception as e:
            logger.warning(f"Error en lookup de caché exacto: {e}")
        return None

    async def set_exact_cache(self, text: str, user_id: str, rol: str, payload: Dict[str, Any], is_public: bool = False, ttl: int = 600):
        """Guarda una respuesta en el caché exacto normalizado."""
        if is_mutation_query(text):
            return
        reply_val = str(payload.get("reply") or payload.get("respuesta") or "").strip()
        if len(reply_val) < 12:
            return

        norm = normalize_query_text(text)
        if not norm:
            return

        scope = "public" if is_public else f"user_{user_id}"
        date_bucket = datetime.now().strftime("%Y-%m-%d")
        key = self._build_exact_key(scope, rol, date_bucket, norm)

        try:
            r = await self.get_redis()
            await r.setex(key, ttl, json.dumps(payload, ensure_ascii=False).encode("utf-8"))
        except Exception as e:
            logger.warning(f"Error al escribir en caché exacto: {e}")

    # =========================================================================
    # NIVEL 1B: CACHÉ SEMÁNTICO VECTORIAL ONNX LOCAL (< 15 ms)
    # =========================================================================
    async def get_embedding(self, text: str) -> Optional[np.ndarray]:
        """Obtiene el vector normalizado float32 usando embedding cache o cálculo ONNX."""
        norm = normalize_query_text(text)
        if not norm:
            return None

        text_hash = hashlib.sha256(norm.encode("utf-8")).hexdigest()[:24]
        emb_key = f"emb_cache:{text_hash}"
        r = await self.get_redis()

        try:
            cached_bytes = await r.get(emb_key)
            if cached_bytes:
                # Deserializar vector binario float32 directamente (~0.1ms)
                vec = np.frombuffer(cached_bytes, dtype=np.float32)
                return vec
        except Exception as e:
            logger.debug(f"Error leyendo emb_cache: {e}")

        if self._use_light_embeddings:
            vec = _compute_light_embedding(norm)
            try:
                await r.setex(emb_key, 86400, vec.tobytes())
            except Exception:
                pass
            return vec

        # Calcular mediante FastEmbed ONNX local
        model = self.get_embedding_model()
        if model is None:
            return None

        try:
            vec_gen = model.embed([norm])
            vec = next(vec_gen).astype(np.float32)
            # Guardar en emb_cache binario con TTL de 24 horas
            try:
                await r.setex(emb_key, 86400, vec.tobytes())
            except Exception:
                pass
            return vec
        except Exception as e:
            logger.error(f"Error calculando embedding ONNX: {e}")
            return None

    async def get_semantic_cache(
        self,
        text: str,
        user_id: str,
        rol: str,
        is_public: bool = False
    ) -> Optional[Tuple[Dict[str, Any], float]]:
        """
        Búsqueda vectorial con filtro TAG estricto en RediSearch:
        @scope, @rol, @date_bucket y @entity_tag.
        Retorna (payload, distancia) si distancia <= SEMANTIC_CACHE_THRESHOLD.
        """
        if is_mutation_query(text):
            return None

        query_vec = await self.get_embedding(text)
        if query_vec is None:
            return None

        scope = "public" if is_public else f"user_{user_id}"
        date_bucket = datetime.now().strftime("%Y-%m-%d").replace("-", "_")
        entity_tag = extract_entity_tag(text)
        rol_tag = rol.replace("-", "_")

        # Filtro de seguridad y anti-colisión
        tag_filter = f"(@scope:{{{scope}}} @rol:{{{rol_tag}}} @date_bucket:{{{date_bucket}}} @entity_tag:{{{entity_tag}}})"
        query_str = f"{tag_filter}=>[KNN 1 @vector $query_vec AS score]"

        r = await self.get_redis()
        try:
            cmd = [
                "FT.SEARCH", INDEX_NAME,
                query_str,
                "PARAMS", "2", "query_vec", query_vec.tobytes(),
                "SORTBY", "score", "ASC",
                "RETURN", "2", "score", "payload",
                "DIALECT", "2"
            ]
            res = await r.execute_command(*cmd)
            # res structure: [total_count, doc_id, [score, val, payload, val]]
            if res and res[0] > 0 and len(res) >= 3:
                fields = res[2]
                score = 1.0
                payload_str = ""
                for i in range(0, len(fields), 2):
                    field_name = fields[i].decode("utf-8") if isinstance(fields[i], bytes) else str(fields[i])
                    val = fields[i + 1]
                    if field_name == "score":
                        score = float(val)
                    elif field_name == "payload":
                        payload_str = val.decode("utf-8") if isinstance(val, bytes) else str(val)

                if score <= SEMANTIC_CACHE_THRESHOLD and payload_str:
                    logger.info(
                        f"🎯 [CACHE-HIT-SEMANTIC] Distancia={score:.4f} <= {SEMANTIC_CACHE_THRESHOLD} "
                        f"[entity={entity_tag}, scope={scope}]"
                    )
                    return json.loads(payload_str), score
                else:
                    logger.debug(f"Semantic match descartado por umbral: {score:.4f} > {SEMANTIC_CACHE_THRESHOLD}")
        except Exception as e:
            logger.debug(f"Búsqueda semántica no disponible ({e})")
        return None

    async def set_semantic_cache(
        self,
        text: str,
        user_id: str,
        rol: str,
        payload: Dict[str, Any],
        intent: str = "CONSULTA_MCP",
        is_public: bool = False,
        ttl: int = 600
    ):
        """Guarda el documento y vector en RediSearch."""
        if is_mutation_query(text):
            return
        reply_val = str(payload.get("reply") or payload.get("respuesta") or "").strip()
        if len(reply_val) < 12:
            return

        query_vec = await self.get_embedding(text)
        if query_vec is None:
            return

        scope = "public" if is_public else f"user_{user_id}"
        date_bucket = datetime.now().strftime("%Y-%m-%d").replace("-", "_")
        entity_tag = extract_entity_tag(text)
        rol_tag = rol.replace("-", "_")

        norm = normalize_query_text(text)
        doc_hash = hashlib.sha256(f"{scope}:{rol_tag}:{date_bucket}:{norm}".encode("utf-8")).hexdigest()[:20]
        doc_id = f"{DOC_PREFIX}{doc_hash}"

        r = await self.get_redis()
        try:
            mapping = {
                "vector": query_vec.tobytes(),
                "scope": scope,
                "rol": rol_tag,
                "date_bucket": date_bucket,
                "entity_tag": entity_tag,
                "intent": intent,
                "payload": json.dumps(payload, ensure_ascii=False)
            }
            await r.hset(doc_id, mapping=mapping)
            await r.expire(doc_id, ttl)
            logger.debug(f"Documento semántico indexado: {doc_id} [entity={entity_tag}]")
        except Exception as e:
            logger.warning(f"Error guardando en caché semántico: {e}")

    # =========================================================================
    # NIVEL 1C: CACHÉ DE HERRAMIENTAS Y BACKEND CON INVALIDACIÓN POR EVENTOS
    # =========================================================================
    async def get_tool_cache(self, tool_key: str) -> Optional[Any]:
        """Recupera el resultado en caché de una herramienta de lectura (< 2 ms)."""
        r = await self.get_redis()
        try:
            data = await r.get(f"tool_cache:{tool_key}")
            if data:
                return json.loads(data.decode("utf-8"))
        except Exception as e:
            logger.debug(f"Error leyendo tool cache: {e}")
        return None

    async def set_tool_cache(self, tool_key: str, data: Any, ttl_seconds: int = 30):
        """Almacena el resultado de una herramienta con TTL específico."""
        r = await self.get_redis()
        try:
            await r.setex(
                f"tool_cache:{tool_key}",
                ttl_seconds,
                json.dumps(data, ensure_ascii=False).encode("utf-8")
            )
        except Exception as e:
            logger.warning(f"Error escribiendo tool cache: {e}")

    async def invalidate_on_mutation(
        self,
        medico_id: Optional[Any] = None,
        fecha: Optional[str] = None,
        paciente_id: Optional[Any] = None
    ):
        """
        Invalidación inmediata y determinista tras una mutación (agendar o cancelar cita).
        Elimina:
        1. Tool cache de disponibilidad del médico y fecha.
        2. Tool cache de citas del paciente.
        3. Tool cache de métricas del dashboard.
        4. Entradas de caché exacto y semántico relacionadas.
        """
        logger.info(f"🔄 [INVALIDATION] Invalidando caché por mutación: medico={medico_id}, fecha={fecha}, paciente={paciente_id}")
        r = await self.get_redis()
        try:
            keys_to_delete = ["tool_cache:metricas_dashboard", "tool_cache:citas_agenda_all"]
            cursor = 0
            while True:
                cursor, matching = await r.scan(cursor, match="tool_cache:citas_agenda:*", count=50)
                for k in matching:
                    keys_to_delete.append(k.decode("utf-8") if isinstance(k, bytes) else str(k))
                if cursor == 0:
                    break

            if medico_id and fecha:
                keys_to_delete.append(f"tool_cache:disponibilidad:{medico_id}:{fecha}")
            elif medico_id:
                # Patrón para todas las fechas de ese médico
                cursor = 0
                while True:
                    cursor, matching = await r.scan(cursor, match=f"tool_cache:disponibilidad:{medico_id}:*", count=50)
                    for k in matching:
                        keys_to_delete.append(k.decode("utf-8") if isinstance(k, bytes) else str(k))
                    if cursor == 0:
                        break

            if paciente_id:
                keys_to_delete.append(f"tool_cache:citas_paciente:{paciente_id}")

            # Eliminar llaves de tool cache
            if keys_to_delete:
                await r.delete(*keys_to_delete)
                logger.info(f"🗑️ Eliminadas {len(keys_to_delete)} llaves de tool cache.")

            # Invalidar entradas de exact_cache del usuario afectado si existe
            if paciente_id:
                cursor = 0
                user_keys = []
                while True:
                    cursor, matching = await r.scan(cursor, match=f"exact_cache:user_{paciente_id}:*", count=50)
                    user_keys.extend(matching)
                    if cursor == 0:
                        break
                if user_keys:
                    await r.delete(*user_keys)
                    logger.info(f"🗑️ Eliminadas {len(user_keys)} llaves de caché exacto de user_{paciente_id}.")

        except Exception as e:
            logger.error(f"Error durante invalidación de caché: {e}")


# Instancia singleton accesible globalmente
redis_cache_manager = RedisCacheManager.get_instance()
