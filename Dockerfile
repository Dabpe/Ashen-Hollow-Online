FROM node:22-bookworm-slim AS web
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS server
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ASHEN_MODE=friends PORT=8000
WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN python -m pip install --no-cache-dir -r ./backend/requirements.txt
COPY backend/app/ ./backend/app/
COPY game_data/ ./game_data/
COPY scripts/playtest.py ./scripts/playtest.py
COPY --from=web /build/dist/ ./frontend/dist/
USER 10001:10001
EXPOSE 8000
CMD ["python", "scripts/playtest.py"]
