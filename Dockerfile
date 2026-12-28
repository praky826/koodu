# One container, one process, one volume. Run behind HTTPS.
FROM node:24-slim AS web
WORKDIR /app
COPY web/package.json web/package-lock.json web/
# The voice SDK names "node" as a peer dependency, so npm installs that package too. Its
# node_modules/.bin/node would shadow this image's Node (and needs libatomic), so drop it.
RUN npm --prefix web ci --no-audit --no-fund \
    && rm -rf web/node_modules/node web/node_modules/.bin/node
COPY content/ content/
COPY web/ web/
RUN npm --prefix web run build

FROM python:3.13-slim
RUN pip install --no-cache-dir --root-user-action=ignore uv==0.14.0
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock README.md ./
COPY server/ server/
RUN uv sync --locked --no-dev
COPY content/ content/
COPY web/src/ web/src/
COPY --from=web /app/web/dist/ web/dist/
COPY tools/backup.sh tools/

RUN useradd --system --uid 10001 koodu && mkdir /data && chown koodu /data
USER koodu
ENV KOODU_DATA=/data KOODU_HOST=0.0.0.0 KOODU_PORT=8000 PYTHONUNBUFFERED=1
# The host attaches a lasting disk at /data. No VOLUME line: Railway refuses to build with one.
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD ["/app/.venv/bin/python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4)"]
# Exec form, so a stop signal reaches the server and running jobs finish.
CMD ["/app/.venv/bin/python", "-m", "koodu.serve"]
