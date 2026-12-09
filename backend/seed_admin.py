"""CLI utility to create or promote an administrator account in SQLite."""

import argparse

from app.database import get_connection, init_db
from app.utils.security import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote a SOCIAL administrator account.")
    parser.add_argument("--username", default="admin", help="Admin username (default: admin)")
    parser.add_argument("--email", default="admin@social.local", help="Admin email (default: admin@social.local)")
    parser.add_argument("--full-name", default="Platform Administrator", help="Admin display name")
    parser.add_argument("--password", default="Admin@12345", help="Admin password (default: Admin@12345)")
    parser.add_argument("--department", default="IT & Operations", help="Department name")
    parser.add_argument("--job-title", default="System Administrator", help="Job title")
    args = parser.parse_args()

    init_db()
    conn = get_connection()
    try:
        username = args.username.strip()
        email = args.email.strip().lower()
        existing = conn.execute(
            "SELECT id, username, email FROM users WHERE username = ? OR email = ?",
            (username, email),
        ).fetchone()
        if existing is not None:
            conn.execute(
                """
                UPDATE users
                SET is_admin = 1, is_active = 1,
                    updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                WHERE id = ?
                """,
                (existing["id"],),
            )
            conn.commit()
            print(f"Promoted existing user '{existing['username']}' ({existing['email']}) to Administrator.")
            return

        conn.execute(
            """
            INSERT INTO users (username, email, full_name, password_hash, department, job_title, bio, is_admin, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)
            """,
            (
                username,
                email,
                args.full_name.strip(),
                hash_password(args.password),
                args.department.strip(),
                args.job_title.strip(),
                "Internal platform administrator.",
            ),
        )
        conn.commit()
        print(f"Created Administrator account '{username}' ({email}).")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
