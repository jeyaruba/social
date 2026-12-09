"""Authentication endpoints: registration, login, logout, and current user."""

import sqlite3
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_db
from app.dependencies import get_current_token_payload, get_current_user
from app.schemas import AuthResponse, UserLoginRequest, UserProfileResponse, UserRegisterRequest
from app.utils.helpers import build_user_profile
from app.utils.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, db: sqlite3.Connection = Depends(get_db)) -> AuthResponse:
    """Register a new internal social platform user with salted PBKDF2 password hashing."""
    existing = db.execute(
        "SELECT id, username, email FROM users WHERE username = ? OR email = ?",
        (payload.username, payload.email),
    ).fetchone()
    if existing is not None:
        if existing["username"].lower() == payload.username.lower():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered.")

    password_hash = hash_password(payload.password)
    cursor = db.execute(
        """
        INSERT INTO users (username, email, full_name, password_hash, department, job_title)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            payload.username,
            payload.email,
            payload.full_name,
            password_hash,
            payload.department or "General",
            payload.job_title or "Team Member",
        ),
    )
    db.commit()

    user = db.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    token, _jti, _exp = create_access_token(user["id"])
    return AuthResponse(access_token=token, user=build_user_profile(db, user, user["id"]))


@router.post("/login", response_model=AuthResponse)
def login(payload: UserLoginRequest, db: sqlite3.Connection = Depends(get_db)) -> AuthResponse:
    """Authenticate an existing user by username or email and return a bearer JWT."""
    identifier = payload.identifier
    user = db.execute(
        "SELECT * FROM users WHERE username = ? OR email = ?",
        (identifier, identifier.lower()),
    ).fetchone()

    if user is None or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
        )
    if not bool(user["is_active"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is deactivated. Please contact an administrator.",
        )

    token, _jti, _exp = create_access_token(user["id"])
    return AuthResponse(access_token=token, user=build_user_profile(db, user, user["id"]))


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(
    token_payload: dict = Depends(get_current_token_payload),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Revoke the current JWT token on the server so it cannot be reused."""
    jti = token_payload["jti"]
    expires_at = datetime.fromtimestamp(token_payload["exp"], tz=timezone.utc).isoformat()
    db.execute(
        "INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)",
        (jti, expires_at),
    )
    db.commit()
    return {"message": "Successfully logged out."}


@router.get("/me", response_model=UserProfileResponse)
def get_me(
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> UserProfileResponse:
    """Return the authenticated user's full profile."""
    return build_user_profile(db, current_user, current_user["id"])
