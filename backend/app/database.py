"""SQLite connection management and schema initialization."""

import sqlite3
from collections.abc import Generator

from app.config import DATABASE_PATH
from app.models import SCHEMA_SQL


def get_connection() -> sqlite3.Connection:
    """Open a configured SQLite connection with foreign keys enabled."""
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DATABASE_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_db() -> Generator[sqlite3.Connection, None, None]:
    """Yield a SQLite connection per FastAPI request and ensure it closes."""
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    """Create all SQLite tables and indexes if they do not exist."""
    conn = get_connection()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()
