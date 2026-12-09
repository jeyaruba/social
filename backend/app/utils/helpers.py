"""Shared SQLite query and serialization helpers for SOCIAL routers."""

import sqlite3
from typing import Mapping

from app.schemas import CommentResponse, PostResponse, UserProfileResponse, UserSummary


def row_to_user_summary(row: Mapping) -> UserSummary:
    """Serialize a user row (or prefixed user fields) into UserSummary."""
    return UserSummary(
        id=row["id"],
        username=row["username"],
        full_name=row["full_name"],
        department=row["department"],
        job_title=row["job_title"],
        avatar_url=row["avatar_url"],
        is_admin=bool(row["is_admin"]),
        is_active=bool(row["is_active"]),
    )


def build_user_profile(
    db: sqlite3.Connection, user: sqlite3.Row, viewer_id: int | None = None
) -> UserProfileResponse:
    """Build a complete UserProfileResponse with follower, following, and post counts."""
    user_id = user["id"]
    followers_count = db.execute(
        "SELECT COUNT(*) FROM follows WHERE following_id = ?", (user_id,)
    ).fetchone()[0]
    following_count = db.execute(
        "SELECT COUNT(*) FROM follows WHERE follower_id = ?", (user_id,)
    ).fetchone()[0]
    posts_count = db.execute(
        "SELECT COUNT(*) FROM posts WHERE author_id = ?", (user_id,)
    ).fetchone()[0]

    is_following = False
    if viewer_id is not None and viewer_id != user_id:
        row = db.execute(
            "SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?",
            (viewer_id, user_id),
        ).fetchone()
        is_following = row is not None

    return UserProfileResponse(
        id=user_id,
        username=user["username"],
        email=user["email"],
        full_name=user["full_name"],
        department=user["department"],
        job_title=user["job_title"],
        bio=user["bio"],
        avatar_url=user["avatar_url"],
        is_admin=bool(user["is_admin"]),
        is_active=bool(user["is_active"]),
        created_at=user["created_at"],
        followers_count=followers_count,
        following_count=following_count,
        posts_count=posts_count,
        is_following=is_following,
    )


def hydrate_posts(
    db: sqlite3.Connection, post_rows: list[sqlite3.Row], viewer_id: int
) -> list[PostResponse]:
    """Hydrate post rows (joined with author columns) with likes and comments."""
    if not post_rows:
        return []

    post_ids = [row["id"] for row in post_rows]
    placeholders = ",".join("?" for _ in post_ids)

    like_rows = db.execute(
        f"SELECT post_id, COUNT(*) AS cnt FROM likes WHERE post_id IN ({placeholders}) GROUP BY post_id",
        post_ids,
    ).fetchall()
    likes_map = {row["post_id"]: row["cnt"] for row in like_rows}

    liked_rows = db.execute(
        f"SELECT post_id FROM likes WHERE post_id IN ({placeholders}) AND user_id = ?",
        [*post_ids, viewer_id],
    ).fetchall()
    liked_post_ids = {row["post_id"] for row in liked_rows}

    comment_rows = db.execute(
        f"""
        SELECT
            c.id, c.post_id, c.content, c.created_at,
            u.id AS author_id, u.username AS author_username, u.full_name AS author_full_name,
            u.department AS author_department, u.job_title AS author_job_title,
            u.avatar_url AS author_avatar_url, u.is_admin AS author_is_admin,
            u.is_active AS author_is_active
        FROM comments c
        JOIN users u ON u.id = c.author_id
        WHERE c.post_id IN ({placeholders})
        ORDER BY c.created_at ASC, c.id ASC
        """,
        post_ids,
    ).fetchall()

    comments_map: dict[int, list[CommentResponse]] = {pid: [] for pid in post_ids}
    for c in comment_rows:
        comments_map[c["post_id"]].append(
            CommentResponse(
                id=c["id"],
                post_id=c["post_id"],
                content=c["content"],
                created_at=c["created_at"],
                author=UserSummary(
                    id=c["author_id"],
                    username=c["author_username"],
                    full_name=c["author_full_name"],
                    department=c["author_department"],
                    job_title=c["author_job_title"],
                    avatar_url=c["author_avatar_url"],
                    is_admin=bool(c["author_is_admin"]),
                    is_active=bool(c["author_is_active"]),
                ),
            )
        )

    results: list[PostResponse] = []
    for p in post_rows:
        post_comments = comments_map.get(p["id"], [])
        results.append(
            PostResponse(
                id=p["id"],
                content=p["content"],
                image_url=p["image_url"],
                created_at=p["created_at"],
                updated_at=p["updated_at"],
                author=UserSummary(
                    id=p["author_id"],
                    username=p["author_username"],
                    full_name=p["author_full_name"],
                    department=p["author_department"],
                    job_title=p["author_job_title"],
                    avatar_url=p["author_avatar_url"],
                    is_admin=bool(p["author_is_admin"]),
                    is_active=bool(p["author_is_active"]),
                ),
                likes_count=likes_map.get(p["id"], 0),
                comments_count=len(post_comments),
                is_liked=p["id"] in liked_post_ids,
                comments=post_comments,
            )
        )
    return results


def create_notification(
    db: sqlite3.Connection,
    recipient_id: int,
    actor_id: int,
    notif_type: str,
    message: str,
    post_id: int | None = None,
) -> None:
    """Insert a notification row unless actor and recipient are the same user."""
    if recipient_id == actor_id:
        return
    db.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, post_id, message)
        VALUES (?, ?, ?, ?, ?)
        """,
        (recipient_id, actor_id, notif_type, post_id, message),
    )
