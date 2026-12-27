# Сборка из корня репозитория: docker build -f Backend/Dockerfile .

# ---- этап 0: собираем фронт (React + TypeScript + Vite) ----
FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 120000 \
 && npm config set fetch-timeout 300000 \
 && npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- этап 1: ставим зависимости в виртуальное окружение ----
FROM python:3.11-slim-bookworm AS builder
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY Backend/requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt

# ---- этап 2: лёгкий образ без инструментов сборки, запуск не от root ----
FROM python:3.11-slim-bookworm
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH="/opt/venv/bin:$PATH"
RUN groupadd --system app && useradd --system --gid app --home-dir /srv app
COPY --from=builder /opt/venv /opt/venv
WORKDIR /srv/Backend
COPY --chown=app:app Backend/ /srv/Backend/
COPY --chown=app:app Agent/ /srv/Agent/
# Готовая сборка фронта: index.html, assets/ и static/ (шрифты, картинки)
COPY --from=frontend --chown=app:app /frontend/dist /srv/frontend/dist
USER app

EXPOSE 8080
# Команда по умолчанию: веб-часть (API и мини-апп). Бот запускается отдельной командой в docker-compose.yml.
CMD ["uvicorn", "app.api.main:app", "--host", "0.0.0.0", "--port", "8080"]