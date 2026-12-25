# One container, one process, one volume. Run behind HTTPS.
FROM node:24-slim AS web
WORKDIR /app
COPY web/package.json web/package-lock.json web/
RUN npm --prefix web ci --no-audit --no-fund
COPY content/ content/
COPY web/ web/
RUN npm --prefix web run build

FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock README.md ./
COPY server/ server/
RUN uv sync --locked --no-dev
COPY content/ content/
COPY web/src/ web/src/
COPY --from=web /app/web/dist/ web/dist/

RUN useradd --system --uid 10001 koodu && mkdir /data && chown koodu /data
USER koodu
ENV KOODU_DATA=/data KOODU_HOST=0.0.0.0 KOODU_PORT=8000 PYTHONUNBUFFERED=1
VOLUME /data
EXPOSE 8000
# Exec form, so a stop signal reaches the server and running jobs finish.
CMD ["/app/.venv/bin/python", "-m", "koodu.serve"]
