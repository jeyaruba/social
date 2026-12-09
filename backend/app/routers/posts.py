"""Posts, news feed, likes, and comments endpoints."""

import sqlite3

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.database import get_db
from app.dependencies import get_current_user, save_uploaded_image
from app.schemas import CommentCreateRequest, CommentResponse, LikeToggleResponse, PostResponse
from app.utils.helpers import create_notification, hydrate_posts, row_to_user_summary

router = APIRouter(prefix="/api/posts", tags=["Posts & Feed"])

POST_SELECT_SQL = """
    SELECT
        p.id, p.content, p.image_url, p.created_at, p.updated_at,
        u.id AS author_id, u.username AS author_username, u.full_name AS author_full_name,
        u.department AS author_department, u.job_title AS author_job_title,
        u.avatar_url AS author_avatar_url, u.is_admin AS author_is_admin,
        u.is_active AS author_is_active
    FROM posts p
    JOIN users u ON u.id = p.author_id
"""


@router.get("/feed", response_model=list[PostResponse])
def get_news_feed(
    scope: str = Query(default="all", pattern="^(all|following)$"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[PostResponse]:
    """Retrieve posts for either the global company feed or the followed-colleagues feed."""
    if scope == "following":
        rows = db.execute(
            f"""
            {POST_SELECT_SQL}
            WHERE u.is_active = 1
              AND (
                  p.author_id = ?
                  OR p.author_id IN (SELECT following_id FROM follows WHERE follower_id = ?)
              )
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT ? OFFSET ?
            """,
            (current_user["id"], current_user["id"], limit, skip),
        ).fetchall()
    else:
        rows = db.execute(
            f"""
            {POST_SELECT_SQL}
            WHERE u.is_active = 1
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT ? OFFSET ?
            """,
            (limit, skip),
        ).fetchall()

    return hydrate_posts(db, rows, current_user["id"])


@router.get("/user/{user_id}", response_model=list[PostResponse])
def get_user_posts(
    user_id: int,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> list[PostResponse]:
    """Fetch posts authored by a specific user."""
    target = db.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    rows = db.execute(
        f"""
        {POST_SELECT_SQL}
        WHERE p.author_id = ?
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT ? OFFSET ?
        """,
        (user_id, limit, skip),
    ).fetchall()
    return hydrate_posts(db, rows, current_user["id"])


@router.get("/{post_id}", response_model=PostResponse)
def get_single_post(
    post_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> PostResponse:
    """Fetch a single post by ID with its comments and like metadata."""
    row = db.execute(f"{POST_SELECT_SQL} WHERE p.id = ?", (post_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    return hydrate_posts(db, [row], current_user["id"])[0]


@router.post("", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def create_post(
    content: str = Form(..., min_length=1, max_length=3000),
    image: UploadFile | None = File(default=None),
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> PostResponse:
    """Create a new post with text content and an optional image attachment."""
    cleaned_content = content.strip()
    if not cleaned_content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Post content cannot be empty.")

    image_url: str | None = None
    if image is not None and image.filename:
        image_url = await save_uploaded_image(image, prefix=f"post_{current_user['id']}")

    cursor = db.execute(
        "INSERT INTO posts (author_id, content, image_url) VALUES (?, ?, ?)",
        (current_user["id"], cleaned_content, image_url),
    )
    db.commit()

    created_row = db.execute(f"{POST_SELECT_SQL} WHERE p.id = ?", (cursor.lastrowid,)).fetchone()
    return hydrate_posts(db, [created_row], current_user["id"])[0]


@router.delete("/{post_id}", status_code=status.HTTP_200_OK)
def delete_post(
    post_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Delete a post if the caller is the post author or an administrator."""
    post = db.execute("SELECT id, author_id FROM posts WHERE id = ?", (post_id,)).fetchone()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")
    if post["author_id"] != current_user["id"] and not bool(current_user["is_admin"]):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this post.")

    db.execute("DELETE FROM posts WHERE id = ?", (post_id,))
    db.commit()
    return {"message": "Post deleted successfully."}


@router.post("/{post_id}/like", response_model=LikeToggleResponse)
def toggle_like_post(
    post_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> LikeToggleResponse:
    """Toggle a like on a post and notify the post author when liked."""
    post = db.execute("SELECT id, author_id FROM posts WHERE id = ?", (post_id,)).fetchone()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    existing = db.execute(
        "SELECT id FROM likes WHERE post_id = ? AND user_id = ?",
        (post_id, current_user["id"]),
    ).fetchone()

    if existing is not None:
        db.execute("DELETE FROM likes WHERE id = ?", (existing["id"],))
        liked = False
    else:
        db.execute(
            "INSERT INTO likes (post_id, user_id) VALUES (?, ?)",
            (post_id, current_user["id"]),
        )
        create_notification(
            db=db,
            recipient_id=post["author_id"],
            actor_id=current_user["id"],
            notif_type="like",
            post_id=post_id,
            message=f"{current_user['full_name']} liked your post.",
        )
        liked = True

    db.commit()
    likes_count = db.execute("SELECT COUNT(*) FROM likes WHERE post_id = ?", (post_id,)).fetchone()[0]
    return LikeToggleResponse(post_id=post_id, liked=liked, likes_count=likes_count)


@router.post("/{post_id}/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
def add_comment(
    post_id: int,
    payload: CommentCreateRequest,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> CommentResponse:
    """Add a comment to a post and notify the post author."""
    post = db.execute("SELECT id, author_id FROM posts WHERE id = ?", (post_id,)).fetchone()
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    cursor = db.execute(
        "INSERT INTO comments (post_id, author_id, content) VALUES (?, ?, ?)",
        (post_id, current_user["id"], payload.content),
    )
    create_notification(
        db=db,
        recipient_id=post["author_id"],
        actor_id=current_user["id"],
        notif_type="comment",
        post_id=post_id,
        message=f"{current_user['full_name']} commented on your post.",
    )
    db.commit()

    created = db.execute("SELECT * FROM comments WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return CommentResponse(
        id=created["id"],
        post_id=created["post_id"],
        content=created["content"],
        created_at=created["created_at"],
        author=row_to_user_summary(current_user),
    )


@router.delete("/{post_id}/comments/{comment_id}", status_code=status.HTTP_200_OK)
def delete_comment(
    post_id: int,
    comment_id: int,
    current_user: sqlite3.Row = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
) -> dict[str, str]:
    """Delete a comment if the caller is the comment author, post author, or admin."""
    comment = db.execute(
        "SELECT id, post_id, author_id FROM comments WHERE id = ? AND post_id = ?",
        (comment_id, post_id),
    ).fetchone()
    if comment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")

    post = db.execute("SELECT author_id FROM posts WHERE id = ?", (post_id,)).fetchone()
    is_post_owner = post is not None and post["author_id"] == current_user["id"]
    if (
        comment["author_id"] != current_user["id"]
        and not is_post_owner
        and not bool(current_user["is_admin"])
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to delete this comment.",
        )

    db.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
    db.commit()
    return {"message": "Comment deleted successfully."}
