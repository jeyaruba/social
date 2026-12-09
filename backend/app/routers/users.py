"""User profile, directory search, suggested colleagues, and follow/unfollow endpoints."""

import sqlite3

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.database import get_db
from app.dependencies import get_current_user, save_uploaded_image
from app.schemas import FollowToggleResponse, UserProfileResponse, UserSummary, UserUpdateRequest
from app.utils.helpers import build_user_profile, create_notification, row_to_user_summary

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("/search", response_model=list[UserProfileResponse])
def search_users(
    q: str = Query(default="", max_length=100, description="Search by name, username, department, or title"),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[UserProfileResponse]:
    """Search active users by full name, username, department, or job title."""
    cleaned = q.strip()
    if cleaned:
        pattern = f"%{cleaned}%"
        rows = db.execute(
            """
            SELECT * FROM users
            WHERE is_active = 1
              AND (full_name LIKE ? OR username LIKE ? OR department LIKE ? OR job_title LIKE ?)
            ORDER BY full_name ASC
            LIMIT ?
            """,
            (pattern, pattern, pattern, pattern, limit),
        ).fetchall()
    else:
        rows = db.execute(
            "SELECT * FROM users WHERE is_active = 1 ORDER BY full_name ASC LIMIT ?",
            (limit,),
        ).fetchall()

    return [build_user_profile(db, row, current_user["id"]) for row in rows]


@router.get("/suggestions", response_model=list[UserProfileResponse])
def get_suggested_users(
    limit: int = Query(default=6, ge=1, le=20),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[UserProfileResponse]:
    """Return active colleagues the current user does not yet follow."""
    rows = db.execute(
        """
        SELECT * FROM users
        WHERE is_active = 1
          AND id != ?
          AND id NOT IN (SELECT following_id FROM follows WHERE follower_id = ?)
        ORDER BY created_at DESC, id DESC
        LIMIT ?
        """,
        (current_user["id"], current_user["id"], limit),
    ).fetchall()
    return [build_user_profile(db, row, current_user["id"]) for row in rows]


@router.put("/me", response_model=UserProfileResponse)
def update_my_profile(
    payload: UserUpdateRequest,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> UserProfileResponse:
    """Update the authenticated user's profile fields."""
    full_name = current_user["full_name"]
    department = current_user["department"]
    job_title = current_user["job_title"]
    bio = current_user["bio"]

    if payload.full_name is not None:
        cleaned_name = payload.full_name.strip()
        if len(cleaned_name) < 2:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Full name is too short.")
        full_name = cleaned_name
    if payload.department is not None:
        department = payload.department.strip() or "General"
    if payload.job_title is not None:
        job_title = payload.job_title.strip() or "Team Member"
    if payload.bio is not None:
        bio = payload.bio.strip()

    db.execute(
        """
        UPDATE users
        SET full_name = ?, department = ?, job_title = ?, bio = ?,
            updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE id = ?
        """,
        (full_name, department, job_title, bio, current_user["id"]),
    )
    db.commit()

    updated = db.execute("SELECT * FROM users WHERE id = ?", (current_user["id"],)).fetchone()
    return build_user_profile(db, updated, current_user["id"])


@router.post("/me/avatar", response_model=UserProfileResponse)
async def upload_my_avatar(
    file: UploadFile = File(...),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> UserProfileResponse:
    """Upload and set a new profile avatar image for the authenticated user."""
    avatar_url = await save_uploaded_image(file, prefix=f"avatar_{current_user['id']}")
    db.execute(
        """
        UPDATE users
        SET avatar_url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE id = ?
        """,
        (avatar_url, current_user["id"]),
    )
    db.commit()

    updated = db.execute("SELECT * FROM users WHERE id = ?", (current_user["id"],)).fetchone()
    return build_user_profile(db, updated, current_user["id"])


@router.get("/{user_id}", response_model=UserProfileResponse)
def get_user_profile(
    user_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> UserProfileResponse:
    """Fetch a user's profile by ID."""
    user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return build_user_profile(db, user, current_user["id"])


@router.get("/{user_id}/followers", response_model=list[UserSummary])
def get_user_followers(
    user_id: int,
    _current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[UserSummary]:
    """List users who follow the given user."""
    target = db.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    rows = db.execute(
        """
        SELECT u.* FROM users u
        JOIN follows f ON f.follower_id = u.id
        WHERE f.following_id = ? AND u.is_active = 1
        ORDER BY u.full_name ASC
        """,
        (user_id,),
    ).fetchall()
    return [row_to_user_summary(row) for row in rows]


@router.get("/{user_id}/following", response_model=list[UserSummary])
def get_user_following(
    user_id: int,
    _current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[UserSummary]:
    """List users whom the given user follows."""
    target = db.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    rows = db.execute(
        """
        SELECT u.* FROM users u
        JOIN follows f ON f.following_id = u.id
        WHERE f.follower_id = ? AND u.is_active = 1
        ORDER BY u.full_name ASC
        """,
        (user_id,),
    ).fetchall()
    return [row_to_user_summary(row) for row in rows]


@router.post("/{user_id}/follow", response_model=FollowToggleResponse)
def toggle_follow_user(
    user_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> FollowToggleResponse:
    """Follow or unfollow another active user."""
    if user_id == current_user["id"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot follow yourself.")

    target = db.execute("SELECT id, is_active FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None or not bool(target["is_active"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    existing = db.execute(
        "SELECT id FROM follows WHERE follower_id = ? AND following_id = ?",
        (current_user["id"], user_id),
    ).fetchone()

    if existing is not None:
        db.execute("DELETE FROM follows WHERE id = ?", (existing["id"],))
        following = False
    else:
        db.execute(
            "INSERT INTO follows (follower_id, following_id) VALUES (?, ?)",
            (current_user["id"], user_id),
        )
        create_notification(
            db=db,
            recipient_id=user_id,
            actor_id=current_user["id"],
            notif_type="follow",
            message=f"{current_user['full_name']} started following you.",
        )
        following = True

    db.commit()

    followers_count = db.execute(
        "SELECT COUNT(*) FROM follows WHERE following_id = ?", (user_id,)
    ).fetchone()[0]
    return FollowToggleResponse(user_id=user_id, following=following, followers_count=followers_count)
