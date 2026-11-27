import time
import json
import logging
from collections import deque
from contextlib import contextmanager
from typing import Dict, Any, List, Optional

logger = logging.getLogger("latency_profiler")


class LatencyProfiler:
    """
    Telemetría de precisión sub-milisegundo para el pipeline del Asistente Médico IA.
    Registra tiempos de ejecución en cada etapa:
    - defense_ms: PromptDefenseService
    - cache_lookup_ms: Búsqueda exacta y semántica en Redis
    - router_ms: Enrutamiento y pre-fetch determinista
    - checkpoint_read_ms: Lectura de estado conversacional
    - llm_call_1_ms: Primera llamada a IA (o streaming)
    - tool_exec_ms: Ejecución de herramientas MCP / Backend
    - llm_call_2_ms: Segunda llamada a IA (síntesis clínica)
    - ttft_ms: Time-To-First-Token (streaming)
    - total_ms: Tiempo de respuesta extremo a extremo
    """

    # Buffer circular en memoria para métricas históricas de supervisión (últimas 200 peticiones)
    _history: deque = deque(maxlen=200)

    def __init__(self, request_id: Optional[str] = None):
        self.request_id = request_id or f"req_{int(time.time() * 1000)}"
        self.start_time = time.perf_counter()
        self.defense_ms: float = 0.0
        self.cache_lookup_ms: float = 0.0
        self.router_ms: float = 0.0
        self.checkpoint_read_ms: float = 0.0
        self.llm_call_1_ms: float = 0.0
        self.tool_exec_ms: float = 0.0
        self.llm_call_2_ms: float = 0.0
        self.ttft_ms: float = 0.0
        self.cache_write_ms: float = 0.0
        self.total_ms: float = 0.0
        self.cache_status: str = "MISS"  # HIT_EXACT, HIT_SEMANTIC, HIT_TOOL, MISS, BYPASS_MUTATION
        self.lane_used: str = "LANE_3_AGENTIC"  # LANE_1_FAST_PATH, LANE_2_PREFETCH, LANE_3_AGENTIC, BLOCKED_SECURITY

    @contextmanager
    def measure(self, stage: str):
        """Context manager para medir el tiempo de una etapa en milisegundos."""
        t0 = time.perf_counter()
        try:
            yield
        finally:
            elapsed = (time.perf_counter() - t0) * 1000.0
            if hasattr(self, stage):
                setattr(self, stage, round(elapsed, 2))

    def record_stage(self, stage: str, duration_ms: float):
        """Asigna directamente el tiempo de una etapa."""
        if hasattr(self, stage):
            setattr(self, stage, round(duration_ms, 2))

    def record_ttft(self):
        """Registra el Time-To-First-Token si aún no se ha medido."""
        if self.ttft_ms == 0.0:
            self.ttft_ms = round((time.perf_counter() - self.start_time) * 1000.0, 2)

    def finish(self) -> "LatencyProfiler":
        """Calcula el tiempo total y persiste en el buffer circular de supervisión."""
        self.total_ms = round((time.perf_counter() - self.start_time) * 1000.0, 2)
        snapshot = self.to_dict()
        LatencyProfiler._history.append(snapshot)

        # Log estructurado JSON para observabilidad
        logger.info(f"📊 [PROFILER] {json.dumps(snapshot)}")
        return self

    def to_dict(self) -> Dict[str, Any]:
        return {
            "request_id": self.request_id,
            "cache_status": self.cache_status,
            "lane_used": self.lane_used,
            "total_ms": self.total_ms,
            "ttft_ms": self.ttft_ms,
            "defense_ms": self.defense_ms,
            "cache_lookup_ms": self.cache_lookup_ms,
            "router_ms": self.router_ms,
            "checkpoint_read_ms": self.checkpoint_read_ms,
            "llm_call_1_ms": self.llm_call_1_ms,
            "tool_exec_ms": self.tool_exec_ms,
            "llm_call_2_ms": self.llm_call_2_ms,
            "cache_write_ms": self.cache_write_ms
        }

    def to_headers(self) -> Dict[str, str]:
        """Genera headers HTTP para trazabilidad en Nginx y clientes."""
        breakdown = (
            f"defense={self.defense_ms}ms, "
            f"cache={self.cache_lookup_ms}ms, "
            f"router={self.router_ms}ms, "
            f"chkpt={self.checkpoint_read_ms}ms, "
            f"llm1={self.llm_call_1_ms}ms, "
            f"tools={self.tool_exec_ms}ms, "
            f"llm2={self.llm_call_2_ms}ms, "
            f"ttft={self.ttft_ms}ms"
        )
        return {
            "X-Total-Latency-Ms": str(self.total_ms),
            "X-Cache-Status": self.cache_status,
            "X-Execution-Lane": self.lane_used,
            "X-Latency-Breakdown": breakdown
        }

    @classmethod
    def get_supervision_metrics(cls) -> Dict[str, Any]:
        """Calcula agregaciones P50, P95 y Cache Hit Rate para el panel de supervisión."""
        if not cls._history:
            return {
                "total_requests": 0,
                "p50_latency_ms": 0.0,
                "p95_latency_ms": 0.0,
                "avg_ttft_ms": 0.0,
                "cache_hit_rate_pct": 0.0,
                "recent_requests": []
            }

        history_list = list(cls._history)
        total_reqs = len(history_list)
        latencies = sorted([r["total_ms"] for r in history_list])

        p50 = latencies[int(len(latencies) * 0.50)] if latencies else 0.0
        p95 = latencies[int(len(latencies) * 0.95)] if latencies else 0.0

        ttft_vals = [r["ttft_ms"] for r in history_list if r["ttft_ms"] > 0]
        avg_ttft = round(sum(ttft_vals) / len(ttft_vals), 2) if ttft_vals else 0.0

        hits = sum(1 for r in history_list if r["cache_status"] in ["HIT_EXACT", "HIT_SEMANTIC", "HIT_TOOL"])
        hit_rate = round((hits / total_reqs) * 100.0, 1)

        return {
            "total_requests": total_reqs,
            "p50_latency_ms": round(p50, 2),
            "p95_latency_ms": round(p95, 2),
            "avg_ttft_ms": avg_ttft,
            "cache_hit_rate_pct": hit_rate,
            "recent_requests": history_list[-15:]
        }
