import os

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.features.admin.routes import router as admin_router
from app.features.closet.routes import router as closet_router
from app.features.friends.routes import router as friends_router
from app.features.outfits.routes import router as outfits_router
from app.features.push.routes import router as push_router
from app.features.users.routes import router as users_router
from app.features.users.service import AuthError
from app.infra import metrics  # noqa: F401  (registers the closet numbers on /metrics)


def create_app() -> FastAPI:
    app = FastAPI(title="Mari Clothes API", version=os.getenv("APP_VERSION", "dev"))

    # In production the web app and API share one address, so CORS only matters in local dev.
    origins = os.getenv("CORS_ORIGINS", "http://localhost:8081").split(",")
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": app.version}

    @app.exception_handler(AuthError)
    def auth_error(_: Request, exc: AuthError) -> JSONResponse:
        return JSONResponse({"detail": exc.detail}, status_code=exc.status)

    app.include_router(users_router)
    app.include_router(closet_router)
    app.include_router(outfits_router)
    app.include_router(friends_router)
    app.include_router(push_router)
    app.include_router(admin_router)

    Instrumentator().instrument(app).expose(app, include_in_schema=False)  # serves /metrics
    return app


app = create_app()
