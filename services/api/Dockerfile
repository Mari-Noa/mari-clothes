# syntax=docker/dockerfile:1
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/srv/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
# The background-removal model (43 MB). The checksum makes the build fail if the file ever changes.
ADD --checksum=sha256:75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb \
    https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx ./models/silueta.onnx
RUN chmod 644 ./models/silueta.onnx
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
USER nobody
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
