
import sqlite3
from pathlib import Path
from datetime import datetime
from uuid import uuid4

# --------------------------------------------------
# Database Paths
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]
DB_PATH = BASE_DIR / "prompt_studio.db"


# --------------------------------------------------
# Database Connection
# --------------------------------------------------

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


# --------------------------------------------------
# Database Initialization
# --------------------------------------------------

def initialize_database():
    """Create the Prompt Studio database and table."""

    with get_connection() as conn:
        conn.execute("""
    CREATE TABLE IF NOT EXISTS prompts (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        category TEXT DEFAULT 'General',
        description TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
""")

        conn.commit()


# --------------------------------------------------
# Save Prompt
# --------------------------------------------------

def save_prompt(
    title: str,
    content: str,
    category: str = "General",
    description: str = "",
):
    """Save a new reusable prompt."""

    prompt_id = str(uuid4())
    now = datetime.now().astimezone().isoformat()

    with get_connection() as conn:
        conn.execute("""
            INSERT INTO prompts (
                id, title, content, category,
                description, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            prompt_id,
            title.strip(),
            content,
            category,
            description.strip(),
            now,
            now,
        ))

        conn.commit()

    return get_prompt(prompt_id)


# --------------------------------------------------
# Get Single Prompt
# --------------------------------------------------

def get_prompt(prompt_id: str):
    """Retrieve a prompt by ID."""

    with get_connection() as conn:
        row = conn.execute("""
            SELECT *
            FROM prompts
            WHERE id = ?
        """, (prompt_id,)).fetchone()

        return dict(row) if row else None


# --------------------------------------------------
# List Prompts
# --------------------------------------------------

def list_prompts():
    """Retrieve all prompts, newest updated first."""

    with get_connection() as conn:
        rows = conn.execute("""
            SELECT *
            FROM prompts
            ORDER BY updated_at DESC
        """).fetchall()

        return [dict(row) for row in rows]


# --------------------------------------------------
# Update Prompt
# --------------------------------------------------

def update_prompt(
    prompt_id: str,
    title: str,
    content: str,
    category: str = "General",
    description: str = "",
):
    """Update an existing prompt."""

    now = datetime.now().astimezone().isoformat()

    with get_connection() as conn:
        cursor = conn.execute("""
            UPDATE prompts
            SET title = ?,
                content = ?,
                category = ?,
                description = ?,
                updated_at = ?
            WHERE id = ?
        """, (
            title.strip(),
            content,
            category,
            description.strip(),
            now,
            prompt_id,
        ))

        conn.commit()

        if cursor.rowcount == 0:
            return None

    return get_prompt(prompt_id)


# --------------------------------------------------
# Delete Prompt
# --------------------------------------------------

def delete_prompt(prompt_id: str):
    """Delete a prompt by ID."""

    with get_connection() as conn:
        cursor = conn.execute("""
            DELETE FROM prompts
            WHERE id = ?
        """, (prompt_id,))

        conn.commit()

        return cursor.rowcount > 0


# --------------------------------------------------
# Search Prompts
# --------------------------------------------------

def search_prompts(query: str):
    """Search prompts by title, content, category, or description."""

    search_term = f"%{query.strip()}%"

    with get_connection() as conn:
        rows = conn.execute("""
            SELECT *
            FROM prompts
            WHERE title LIKE ?
               OR content LIKE ?
               OR category LIKE ?
               OR description LIKE ?
            ORDER BY updated_at DESC
        """, (
            search_term,
            search_term,
            search_term,
            search_term,
        )).fetchall()

        return [dict(row) for row in rows]
