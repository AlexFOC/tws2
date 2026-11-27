import asyncio
import time
import json
import statistics
import httpx
from typing import List, Dict, Any

BASE_URL = "http://localhost:3001"


async def benchmark_endpoint(
    client: httpx.AsyncClient,
    endpoint: str,
    payload: Dict[str, Any],
    n_runs: int = 5,
    measure_stream: bool = False
) -> Dict[str, Any]:
    latencies = []
    ttfts = []
    cache_statuses = []
    lanes = []

    for i in range(n_runs):
        t0 = time.perf_counter()
        ttft = None
        cache_status = "N/A"
        lane = "N/A"

        if measure_stream:
            async with client.stream("POST", f"{BASE_URL}{endpoint}", json=payload) as resp:
                async for line in resp.aiter_lines():
                    if ttft is None and line.startswith("data:") and "token" in line:
                        ttft = (time.perf_counter() - t0) * 1000.0
                    if line.startswith("data:") and "lane" in line:
                        try:
                            d = json.loads(line.replace("data:", "").strip())
                            lane = d.get("lane", lane)
                            cache_status = d.get("cache_status", cache_status)
                        except Exception:
                            pass
        else:
            resp = await client.post(f"{BASE_URL}{endpoint}", json=payload)
            cache_status = resp.headers.get("x-cache-status", "MISS")
            lane = resp.headers.get("x-execution-lane", "N/A")

        total_ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(total_ms)
        if ttft is not None:
            ttfts.append(ttft)
        cache_statuses.append(cache_status)
        lanes.append(lane)

        await asyncio.sleep(0.05)

    sorted_lats = sorted(latencies)
    p50 = sorted_lats[int(len(sorted_lats) * 0.50)]
    p95 = sorted_lats[int(len(sorted_lats) * 0.95)]
    avg_ttft = statistics.mean(ttfts) if ttfts else 0.0

    return {
        "p50_ms": round(p50, 2),
        "p95_ms": round(p95, 2),
        "avg_ttft_ms": round(avg_ttft, 2),
        "min_ms": round(min(latencies), 2),
        "max_ms": round(max(latencies), 2),
        "cache_status": cache_statuses[-1],
        "lane": lanes[-1]
    }


async def run_full_benchmark():
    print("=" * 80)
    print("🚀 INICIANDO BENCHMARK DE LATENCIA Y RENDIMIENTO - CENTRO MÉDICO IA")
    print("=" * 80)

    async with httpx.AsyncClient(timeout=20.0) as client:
        # 1. Warmup
        print("\n⏳ Calentando pipeline...")
        await client.get(f"{BASE_URL}/health")
        await client.post(f"{BASE_URL}/api/chat", json={"mensaje": "hola", "usuarioId": 1, "rol": "ROLE_PACIENTE"})

        results = []

        # ESCENARIO 1: Saludo / FAQ Determinista (Lane 1 Fast-Path)
        print("\n[Escenario 1] Evaluando Saludo / Directorio en Lane 1 (Fast-Path)...")
        r1 = await benchmark_endpoint(
            client,
            "/api/chat",
            {"mensaje": "¿Qué especialidades médicas tienen?", "usuarioId": 1, "rol": "ROLE_PACIENTE"},
            n_runs=6
        )
        results.append({
            "escenario": "1. Directorio / Saludo (Lane 1 Fast-Path)",
            "meta": "< 100 ms",
            "p50": f"{r1['p50_ms']} ms",
            "p95": f"{r1['p95_ms']} ms",
            "ttft": "N/A (Síncrono)",
            "lane": r1["lane"],
            "cumple": "✅ CUMPLE" if r1["p50_ms"] < 100 else "❌ EXCEDE"
        })

        # ESCENARIO 2: Cache Hit (Exact / Semantic)
        print("\n[Escenario 2] Evaluando Cache Hit de Consulta Frecuente...")
        # Primer llamado para poblar caché
        await client.post(f"{BASE_URL}/api/chat", json={"mensaje": "horarios de cardiologia", "usuarioId": 1, "rol": "ROLE_PACIENTE"})
        # Benchmark sobre llamadas subsecuentes
        r2 = await benchmark_endpoint(
            client,
            "/api/chat",
            {"mensaje": "horarios de cardiologia", "usuarioId": 1, "rol": "ROLE_PACIENTE"},
            n_runs=8
        )
        results.append({
            "escenario": "2. Cache Hit (Exacto / Semántico)",
            "meta": "< 50 ms",
            "p50": f"{r2['p50_ms']} ms",
            "p95": f"{r2['p95_ms']} ms",
            "ttft": "N/A (Síncrono)",
            "lane": f"{r2['lane']} ({r2['cache_status']})",
            "cumple": "✅ CUMPLE" if r2["p50_ms"] < 50 else "❌ EXCEDE"
        })

        # ESCENARIO 3: Consulta clínica de paso único (Lane 2 Pre-fetch)
        print("\n[Escenario 3] Evaluando Consulta de Disponibilidad en Lane 2 (Pre-fetch)...")
        r3 = await benchmark_endpoint(
            client,
            "/api/chat",
            {"mensaje": "¿A qué hora atiende el Dr. Roberto Sánchez hoy?", "usuarioId": 1, "rol": "ROLE_PACIENTE"},
            n_runs=5
        )
        results.append({
            "escenario": "3. Disponibilidad Clínica (Lane 2 Pre-fetch)",
            "meta": "< 700 ms",
            "p50": f"{r3['p50_ms']} ms",
            "p95": f"{r3['p95_ms']} ms",
            "ttft": "N/A (Síncrono)",
            "lane": r3["lane"],
            "cumple": "✅ CUMPLE" if r3["p50_ms"] < 700 else "❌ EXCEDE"
        })

        # ESCENARIO 4: Streaming SSE con TTFT (Generativo Complejo)
        print("\n[Escenario 4] Evaluando Streaming SSE End-to-End (Time-To-First-Token)...")
        r4 = await benchmark_endpoint(
            client,
            "/api/chat/stream",
            {"mensaje": "Explícame qué hace un traumatólogo y cómo debo prepararme para la consulta", "usuarioId": 1, "rol": "ROLE_PACIENTE"},
            n_runs=4,
            measure_stream=True
        )
        results.append({
            "escenario": "4. Streaming SSE (TTFT Generativo)",
            "meta": "TTFT < 800 ms",
            "p50": f"{r4['p50_ms']} ms",
            "p95": f"{r4['p95_ms']} ms",
            "ttft": f"{r4['avg_ttft_ms']} ms",
            "lane": r4["lane"],
            "cumple": "✅ CUMPLE" if r4["avg_ttft_ms"] < 800 else "❌ EXCEDE"
        })

        # ESCENARIO 5: Mutación de Cita (Agendamiento / Cancelación + Invalidación)
        print("\n[Escenario 5] Evaluando Mutación de Cita con Invalidación de Caché...")
        r5 = await benchmark_endpoint(
            client,
            "/api/chat",
            {"mensaje": "Quiero cancelar mi cita", "usuarioId": 12, "rol": "ROLE_PACIENTE"},
            n_runs=3
        )
        results.append({
            "escenario": "5. Mutación de Cita (Freshness / Invalidation)",
            "meta": "< 1000 ms",
            "p50": f"{r5['p50_ms']} ms",
            "p95": f"{r5['p95_ms']} ms",
            "ttft": "N/A (Síncrono)",
            "lane": "LANE_3_AGENTIC (BYPASS_MUTATION)",
            "cumple": "✅ CUMPLE" if r5["p50_ms"] < 1000 else "❌ EXCEDE"
        })

        # Imprimir reporte
        print("\n" + "=" * 80)
        print("📊 RESULTADOS FINALES DEL BENCHMARK DE LATENCIA")
        print("=" * 80)
        header = f"| {'Escenario':<42} | {'Meta':<14} | {'P50':<9} | {'P95':<9} | {'TTFT':<12} | {'Estado':<10} |"
        print(header)
        print("|" + "-" * 44 + "|" + "-" * 16 + "|" + "-" * 11 + "|" + "-" * 11 + "|" + "-" * 14 + "|" + "-" * 12 + "|")
        for res in results:
            row = f"| {res['escenario']:<42} | {res['meta']:<14} | {res['p50']:<9} | {res['p95']:<9} | {res['ttft']:<12} | {res['cumple']:<10} |"
            print(row)
        print("=" * 80)


if __name__ == "__main__":
    asyncio.run(run_full_benchmark())
