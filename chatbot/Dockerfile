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

# Model IndoBERT (~476 MB) di-gitignore, jadi diambil dari Hugging Face saat
# build. Railway: set HF_MODEL_REPO (repo private -> isi HF_TOKEN sebagai
# variable service, Railway inject ke build time). Set di runtime juga aman:
# chatbot.py jadi fallback ke HF_MODEL_REPO kalau folder model kosong.
ARG HF_MODEL_REPO=""
ARG HF_TOKEN=""
ENV HF_MODEL_REPO=${HF_MODEL_REPO}
ENV HF_TOKEN=${HF_TOKEN}

EXPOSE 8000

# Railway mengisi $PORT. Model dimuat sekali saat import, bukan per request.
CMD ["sh", "-c", "uvicorn chatbot_api:app --host 0.0.0.0 --port ${PORT:-8000}"]
