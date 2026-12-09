"""Notifications endpoints: list, unread count, mark read, mark all read."""

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_db
from app.dependencies import get_current_user
from app.schemas import NotificationListResponse, NotificationResponse, UserSummary

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("", response_model=NotificationListResponse)
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> NotificationListResponse:
    """Fetch recent notifications and total unread count for the authenticated user."""
    rows = db.execute(
        """
        SELECT
            n.id, n.type, n.message, n.post_id, n.is_read, n.created_at,
            u.id AS actor_id, u.username AS actor_username, u.full_name AS actor_full_name,
            u.department AS actor_department, u.job_title AS actor_job_title,
            u.avatar_url AS actor_avatar_url, u.is_admin AS actor_is_admin,
            u.is_active AS actor_is_active
        FROM notifications n
        JOIN users u ON u.id = n.actor_id
        WHERE n.recipient_id = ?
        ORDER BY n.created_at DESC, n.id DESC
        LIMIT ?
        """,
        (current_user["id"], limit),
    ).fetchall()

    unread_count = db.execute(
        "SELECT COUNT(*) FROM notifications WHERE recipient_id = ? AND is_read = 0",
        (current_user["id"],),
    ).fetchone()[0]

    items = [
        NotificationResponse(
            id=row["id"],
            type=row["type"],  # type: ignore[arg-type]
            message=row["message"],
            post_id=row["post_id"],
            is_read=bool(row["is_read"]),
            created_at=row["created_at"],
            actor=UserSummary(
                id=row["actor_id"],
                username=row["actor_username"],
                full_name=row["actor_full_name"],
                department=row["actor_department"],
                job_title=row["actor_job_title"],
                avatar_url=row["actor_avatar_url"],
                is_admin=bool(row["actor_is_admin"]),
                is_active=bool(row["actor_is_active"]),
            ),
        )
        for row in rows
    ]
    return NotificationListResponse(unread_count=unread_count, items=items)


@router.patch("/{notification_id}/read", status_code=status.HTTP_200_OK)
def mark_notification_read(
    notification_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Mark a single notification belonging to the current user as read."""
    row = db.execute(
        "SELECT id FROM notifications WHERE id = ? AND recipient_id = ?",
        (notification_id, current_user["id"]),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    db.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
    db.commit()
    return {"message": "Notification marked as read."}


@router.patch("/read-all", status_code=status.HTTP_200_OK)
def mark_all_notifications_read(
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Mark all unread notifications for the current user as read."""
    db.execute(
        "UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0",
        (current_user["id"],),
    )
    db.commit()
    return {"message": "All notifications marked as read."}
