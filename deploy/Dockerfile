# The whole product in one image: the API, and the interface it serves.
# Built by deploy/product.yaml. Images are pinned by digest, libraries by the lockfiles.

FROM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS interface
WORKDIR /build
RUN npm install --global pnpm@12.29.0
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
# Types are checked in CI. This only bundles.
RUN pnpm exec vite build

FROM python:3.14.11-slim-trixie@sha256:03d49e06b761277805c529646a538515c22d7b1e2240fc62b704b0e027a2ae2e AS python
COPY --from=ghcr.io/astral-sh/uv:0.13.16@sha256:492bbd8e3e2c99944a4c1d7b27710e89394d969552b744997797029223094c09 /uv /bin/uv
# The image already holds the pinned Python, so uv must not fetch another.
ENV UV_PYTHON_PREFERENCE=only-system UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
WORKDIR /app
COPY pyproject.toml uv.lock .python-version README.md LICENSE ./
RUN uv sync --locked --no-dev --no-install-project
COPY src/ src/
RUN uv sync --locked --no-dev

FROM python:3.14.11-slim-trixie@sha256:03d49e06b761277805c529646a538515c22d7b1e2240fc62b704b0e027a2ae2e
LABEL org.opencontainers.image.title="Manufacturing Quality Intelligence" \
      org.opencontainers.image.source="https://github.com/Adanrockzz122/Manufacturing-Quality-Intelligence" \
      org.opencontainers.image.licenses="MIT"
# LightGBM needs OpenMP. Debian's fixes since the base image was built come along.
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin mqi \
    && install -d -o mqi -g mqi /var/lib/mqi /var/lib/mqi/data /var/lib/mqi/artifacts
WORKDIR /app
COPY --from=python /app /app
COPY migrations/ migrations/
COPY alembic.ini ./
COPY docs/results/ docs/results/
COPY --from=interface /build/dist /app/web
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    NUMBA_CACHE_DIR=/tmp/numba \
    MPLCONFIGDIR=/tmp/matplotlib \
    MQI_WEB_DIR=/app/web \
    MQI_DATA_DIR=/var/lib/mqi/data \
    MQI_ARTIFACTS_DIR=/var/lib/mqi/artifacts
USER mqi
EXPOSE 8000
CMD ["python", "-m", "mqi.api", "serve", "--host", "0.0.0.0"]
