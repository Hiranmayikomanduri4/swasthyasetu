from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import admin, auth, citizen, locations, ml, system
from app.core.config import settings
from app.database.seed import seed_demo_data
from app.database.session import Base, SessionLocal, engine
from app.models import entities as _models  # noqa: F401 - ensure all tables are registered


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Initialize schema tables in non-production environments; never auto-seed production
    if not settings.is_production:
        Base.metadata.create_all(bind=engine)
        if settings.should_seed_demo_data:
            db = SessionLocal()
            try:
                seed_demo_data(db)
            finally:
                db.close()

    upload_dir = Path(settings.UPLOAD_DIR) / "reports"
    upload_dir.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "AI-Integrated Health and Sanitation Monitoring Platform for Community Wellbeing. "
        "Connecting Communities. Preventing Health Risks."
    ),
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local uploads folder so locally uploaded report photos render seamlessly
uploads_path = Path(settings.UPLOAD_DIR)
uploads_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")

# Register API routers
app.include_router(system.router, prefix="/api")
app.include_router(locations.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(citizen.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(ml.router, prefix="/api")


@app.get("/")
def root() -> dict:
    return {
        "name": settings.APP_NAME,
        "tagline": "Connecting Communities. Preventing Health Risks.",
        "docs": "/api/docs",
        "health": "/api/health",
    }
