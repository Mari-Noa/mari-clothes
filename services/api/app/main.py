import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator


def create_app() -> FastAPI:
    app = FastAPI(title="Mari Clothes API", version=os.getenv("APP_VERSION", "dev"))

    # In production the web app and API share one address, so CORS only matters in local dev.
    origins = os.getenv("CORS_ORIGINS", "http://localhost:8081").split(",")
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": app.version}

    Instrumentator().instrument(app).expose(app, include_in_schema=False)  # serves /metrics
    return app


app = create_app()
