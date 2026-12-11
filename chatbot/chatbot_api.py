"""HTTP API chatbot Gopa Gym (FastAPI).

Jalankan dari folder chatbot (conda env ml-dl):

    uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload

Model IndoBERT dimuat sekali saat import `chatbot`, bukan per request.
"""

import os
import time
import uuid

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from chatbot import knowledge_base, route_chat

MAX_MESSAGE_CHARS = 500
SESSION_TTL_SECONDS = 30 * 60  # 30 menit

app = FastAPI(title="Gopa Gym Chatbot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CHATBOT_CORS_ORIGINS", "*").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# ponytail: state per session di memori proses. Cukup untuk 1 worker.
# Kalau mau multi-worker/restart-safe, pindah ke Redis atau client-side state token.
sessions: dict[str, dict] = {}  # session_id -> {"state": dict, "touched": float}


def _session_state(session_id: str) -> dict:
    now = time.time()
    expired = [sid for sid, s in sessions.items() if now - s["touched"] > SESSION_TTL_SECONDS]
    for sid in expired:
        sessions.pop(sid, None)

    entry = sessions.setdefault(session_id, {"state": {}, "touched": now})
    entry["touched"] = now
    return entry["state"]


class ChatRequest(BaseModel):
    message: str
    session_id: str | None = None


class ChatResponse(BaseModel):
    session_id: str
    intent: str
    confidence: float
    jawaban: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest) -> ChatResponse:
    session_id = req.session_id or uuid.uuid4().hex
    text = req.message.strip()

    if not text:
        return ChatResponse(
            session_id=session_id,
            intent="",
            confidence=0.0,
            jawaban="Pesan tidak boleh kosong. Silakan tanyakan seputar Gopa Gym.",
        )

    if len(text) > MAX_MESSAGE_CHARS:
        return ChatResponse(
            session_id=session_id,
            intent="",
            confidence=0.0,
            jawaban=f"Pesan terlalu panjang (maks {MAX_MESSAGE_CHARS} karakter). "
            "Silakan ringkas pertanyaan Anda.",
        )

    hasil = route_chat(text, knowledge_base, _session_state(session_id))
    return ChatResponse(session_id=session_id, **hasil)
