import pytest
import httpx
import json
import time


@pytest.mark.asyncio
async def test_stream_endpoint_sse_format():
    """Valida el contrato de Server-Sent Events (SSE) en POST /api/chat/stream."""
    url = "http://localhost:3001/api/chat/stream"
    payload = {
        "mensaje": "Hola, ¿qué servicios médicos tienen?",
        "usuarioId": 1,
        "rol": "ROLE_PACIENTE"
    }

    t0 = time.perf_counter()
    ttft_measured = None
    events_received = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        async with client.stream("POST", url, json=payload) as response:
            assert response.status_code == 200
            assert "text/event-stream" in response.headers.get("content-type", "")

            async for line in response.aiter_lines():
                if ttft_measured is None and line.startswith("data:") and "token" in line:
                    ttft_measured = (time.perf_counter() - t0) * 1000.0

                if line.startswith("event:"):
                    events_received.append(line.replace("event:", "").strip())

    total_ms = (time.perf_counter() - t0) * 1000.0

    assert "status" in events_received
    assert "token" in events_received
    assert "done" in events_received

    if ttft_measured is not None:
        print(f"\n[STREAMING VERIFIED] TTFT: {ttft_measured:.2f}ms | Total: {total_ms:.2f}ms")
        assert ttft_measured < 1000.0, f"TTFT debe ser < 1000ms, fue {ttft_measured:.2f}ms"
