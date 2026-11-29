FROM node:24-bookworm-slim AS web-build
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web/build.mjs web/index.html ./
COPY web/src/ ./src/
COPY web/tests/ ./tests/
RUN npm test && npm run build

FROM nginx:1.28-alpine AS web
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /build/web/dist/ /usr/share/nginx/html/

FROM ghcr.io/astral-sh/uv:0.13.9-python3.13-trixie-slim AS api

WORKDIR /srv/onde-alaga

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

COPY app/ ./app/
COPY alembic.ini ./
COPY migrations/ ./migrations/

CMD [".venv/bin/python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
