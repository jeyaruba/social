"""Application configuration settings for the SOCIAL backend."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_db_path() -> Path:
    raw_url = os.getenv("SOCIAL_DATABASE_URL", "")
    if raw_url.startswith("sqlite:///"):
        return Path(raw_url.removeprefix("sqlite:///"))
    raw_path = os.getenv("SOCIAL_DATABASE_PATH", "")
    if raw_path:
        return Path(raw_path)
    return BASE_DIR / "social.db"


DATABASE_PATH = _resolve_db_path()

# Use an environment variable in production; persistent fallback secret for local development.
SECRET_KEY = os.getenv("SOCIAL_SECRET_KEY", "social-internal-platform-dev-secret-change-in-prod-9f8e7d6c5b4a")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("SOCIAL_TOKEN_EXPIRE_MINUTES", "1440"))  # 24 hours

MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:3000",
    "http://[::1]:5500",
    "http://[::1]:8080",
    "http://[::1]:5173",
    "null",
]
CORS_ORIGIN_REGEX = r"^(https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?|null)$"
CORS_ALLOW_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
CORS_ALLOW_HEADERS = ["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"]
