# Stage 1: Build React + Vite frontend
FROM node:22-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: FastAPI + Google OR-Tools + static frontend
FROM python:3.12-slim
WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

# Ensure non-root containers (e.g. Hugging Face Spaces UID 1000) can write SQLite WAL & uploads
RUN useradd -m -u 1000 appuser && mkdir -p /app/backend/uploads && chown -R 1000:1000 /app
USER 1000

ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "uvicorn main:app --app-dir backend --host 0.0.0.0 --port ${PORT:-7860}"]
