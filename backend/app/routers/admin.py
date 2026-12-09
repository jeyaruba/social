"""Administrator dashboard endpoints for analytics, user management, and moderation."""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_db
from app.dependencies import get_current_admin
from app.routers.posts import POST_SELECT_SQL
from app.schemas import AdminStatsResponse, AdminUserUpdateRequest, PostResponse, UserProfileResponse
from app.utils.helpers import build_user_profile, hydrate_posts

router = APIRouter(prefix="/api/admin", tags=["Admin Dashboard"])


@router.get("/stats", response_model=AdminStatsResponse)
def get_admin_stats(
    _admin: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> AdminStatsResponse:
    """Return platform-wide metrics for the admin dashboard."""
    total_users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    active_users = db.execute("SELECT COUNT(*) FROM users WHERE is_active = 1").fetchone()[0]
    admin_users = db.execute("SELECT COUNT(*) FROM users WHERE is_admin = 1").fetchone()[0]
    total_posts = db.execute("SELECT COUNT(*) FROM posts").fetchone()[0]
    total_comments = db.execute("SELECT COUNT(*) FROM comments").fetchone()[0]
    total_likes = db.execute("SELECT COUNT(*) FROM likes").fetchone()[0]
    total_follows = db.execute("SELECT COUNT(*) FROM follows").fetchone()[0]

    return AdminStatsResponse(
        total_users=total_users,
        active_users=active_users,
        admin_users=admin_users,
        total_posts=total_posts,
        total_comments=total_comments,
        total_likes=total_likes,
        total_follows=total_follows,
    )


@router.get("/users", response_model=list[UserProfileResponse])
def list_all_users(
    q: str = Query(default="", max_length=100),
    admin_user: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> list[UserProfileResponse]:
    """List all users (active and deactivated) for administrative management."""
    cleaned = q.strip()
    if cleaned:
        pattern = f"%{cleaned}%"
        rows = db.execute(
            """
            SELECT * FROM users
            WHERE full_name LIKE ? OR username LIKE ? OR email LIKE ? OR department LIKE ?
            ORDER BY created_at DESC, id DESC
            """,
            (pattern, pattern, pattern, pattern),
        ).fetchall()
    else:
        rows = db.execute("SELECT * FROM users ORDER BY created_at DESC, id DESC").fetchall()

    return [build_user_profile(db, row, admin_user["id"]) for row in rows]


@router.patch("/users/{user_id}", response_model=UserProfileResponse)
def update_user_status(
    user_id: int,
    payload: AdminUserUpdateRequest,
    admin_user: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> UserProfileResponse:
    """Activate/deactivate a user or grant/revoke administrator privileges."""
    target = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if target["id"] == admin_user["id"]:
        if payload.is_active is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot deactivate their own account.",
            )
        if payload.is_admin is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot revoke their own admin role.",
            )

    new_active = int(payload.is_active) if payload.is_active is not None else target["is_active"]
    new_admin = int(payload.is_admin) if payload.is_admin is not None else target["is_admin"]

    db.execute(
        """
        UPDATE users
        SET is_active = ?, is_admin = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
        WHERE id = ?
        """,
        (new_active, new_admin, user_id),
    )
    db.commit()

    updated = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return build_user_profile(db, updated, admin_user["id"])


@router.delete("/users/{user_id}", status_code=status.HTTP_200_OK)
def delete_user_account(
    user_id: int,
    admin_user: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Permanently delete a user and their associated content."""
    if user_id == admin_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot delete their own account.",
        )

    target = db.execute("SELECT id, username FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    db.execute("DELETE FROM users WHERE id = ?", (user_id,))
    db.commit()
    return {"message": f"User '{target['username']}' deleted successfully."}


@router.get("/posts", response_model=list[PostResponse])
def list_all_posts_for_moderation(
    limit: int = Query(default=50, ge=1, le=100),
    admin_user: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> list[PostResponse]:
    """List recent posts across the platform for administrative moderation."""
    rows = db.execute(
        f"{POST_SELECT_SQL} ORDER BY p.created_at DESC, p.id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return hydrate_posts(db, rows, admin_user["id"])


@router.delete("/posts/{post_id}", status_code=status.HTTP_200_OK)
def admin_delete_post(
    post_id: int,
    _admin: sqlite3.Row = Depends(get_current_admin),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Delete any post from the admin moderation dashboard."""
    post = db.execute("SELECT id FROM posts WHERE id = ?", (post_id,)).fetchone()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    db.execute("DELETE FROM posts WHERE id = ?", (post_id,))
    db.commit()
    return {"message": "Post removed by administrator."}
