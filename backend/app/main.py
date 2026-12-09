"""FastAPI application entry point for SOCIAL Internal Social Media Platform."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import (
    CORS_ALLOW_HEADERS,
    CORS_ALLOW_METHODS,
    CORS_ORIGIN_REGEX,
    CORS_ORIGINS,
    UPLOADS_DIR,
)
from app.database import init_db
from app.routers import admin, auth, notifications, posts, users


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize database tables on application startup."""
    init_db()
    yield


app = FastAPI(
    title="SOCIAL - Internal Social Media Platform API",
    description="REST API powering the SOCIAL internal company networking platform.",
    version="1.0.0",
    lifespan=lifespan,
)

# Frontend authenticates via Authorization: Bearer <token> (not cookies), so allow_credentials=False.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=CORS_ALLOW_METHODS,
    allow_headers=CORS_ALLOW_HEADERS,
    allow_private_network=True,
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(posts.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok", "service": "SOCIAL API"}
