FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# torch CPU-only: hindari tarikan CUDA (~2 GB) yang tak terpakai di Railway.
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Model IndoBERT (~476 MB) di-gitignore, jadi diambil dari Hugging Face saat build.
# Build arg HF_MODEL_REPO = repo HF berisi isi models/Transformers/indobert_intent.
# Repo private: isi HF_TOKEN juga (Railway: variable + build arg).
ARG HF_MODEL_REPO=""
ARG HF_TOKEN=""
ENV HF_TOKEN=${HF_TOKEN}
RUN if [ -n "$HF_MODEL_REPO" ]; then \
      python -c "from huggingface_hub import snapshot_download; snapshot_download('${HF_MODEL_REPO}', local_dir='models/Transformers/indobert_intent')"; \
    fi
ENV HF_TOKEN=""

EXPOSE 8000

# Railway mengisi $PORT. Model dimuat sekali saat import, bukan per request.
CMD ["sh", "-c", "uvicorn chatbot_api:app --host 0.0.0.0 --port ${PORT:-8000}"]
