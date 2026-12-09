"""Pydantic request and response schemas for SOCIAL API."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _normalize_text(value: str) -> str:
    return value.strip()


class UserRegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    department: str = Field(default="General", max_length=100)
    job_title: str = Field(default="Team Member", max_length=100)

    @field_validator("username", "email", "full_name", "department", "job_title")
    @classmethod
    def strip_strings(cls, value: str) -> str:
        return _normalize_text(value)

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, value: str) -> str:
        lowered = value.lower()
        if "@" not in lowered or "." not in lowered.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return lowered


class UserLoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=255, description="Username or email")
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("identifier")
    @classmethod
    def strip_identifier(cls, value: str) -> str:
        return value.strip()


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    department: str
    job_title: str
    avatar_url: str | None = None
    is_admin: bool
    is_active: bool


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str
    department: str
    job_title: str
    bio: str
    avatar_url: str | None = None
    is_admin: bool
    is_active: bool
    created_at: datetime
    followers_count: int = 0
    following_count: int = 0
    posts_count: int = 0
    is_following: bool = False


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    department: str | None = Field(default=None, min_length=1, max_length=100)
    job_title: str | None = Field(default=None, min_length=1, max_length=100)
    bio: str | None = Field(default=None, max_length=500)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileResponse


class CommentCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Comment cannot be empty.")
        return cleaned


class CommentResponse(BaseModel):
    id: int
    post_id: int
    content: str
    created_at: datetime
    author: UserSummary


class PostCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=3000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Post content cannot be empty.")
        return cleaned


class PostResponse(BaseModel):
    id: int
    content: str
    image_url: str | None = None
    created_at: datetime
    updated_at: datetime
    author: UserSummary
    likes_count: int = 0
    comments_count: int = 0
    is_liked: bool = False
    comments: list[CommentResponse] = Field(default_factory=list)


class LikeToggleResponse(BaseModel):
    post_id: int
    liked: bool
    likes_count: int


class FollowToggleResponse(BaseModel):
    user_id: int
    following: bool
    followers_count: int


class NotificationResponse(BaseModel):
    id: int
    type: Literal["like", "comment", "follow"]
    message: str
    post_id: int | None = None
    is_read: bool
    created_at: datetime
    actor: UserSummary


class NotificationListResponse(BaseModel):
    unread_count: int
    items: list[NotificationResponse]


class AdminStatsResponse(BaseModel):
    total_users: int
    active_users: int
    admin_users: int
    total_posts: int
    total_comments: int
    total_likes: int
    total_follows: int


class AdminUserUpdateRequest(BaseModel):
    is_active: bool | None = None
    is_admin: bool | None = None
