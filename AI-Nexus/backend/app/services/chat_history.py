
import sqlite3
import json
from pathlib import Path
from uuid import uuid4
from datetime import datetime


# Database location: backend/chat_history.db
BASE_DIR = Path(__file__).resolve().parents[2]
DB_PATH = BASE_DIR / "chat_history.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def initialize_chat_database():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS chats (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL DEFAULT 'New Chat',
                model TEXT,
                document_id TEXT,
                document_filename TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                sources_json TEXT DEFAULT '[]',
                document_filename TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (chat_id) REFERENCES chats(id)
                    ON DELETE CASCADE
            )
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_id
            ON chat_messages(chat_id)
        """)


def create_chat(title="New Chat", model=None):
    chat_id = str(uuid4())
    now = datetime.now().astimezone().isoformat()

    with get_connection() as conn:
        conn.execute("""
            INSERT INTO chats (
                id, title, model, document_id,
                document_filename, created_at, updated_at
            )
            VALUES (?, ?, ?, NULL, NULL, ?, ?)
        """, (chat_id, title, model, now, now))

    return get_chat(chat_id)


def get_chat(chat_id):
    with get_connection() as conn:
        chat = conn.execute(
            "SELECT * FROM chats WHERE id = ?",
            (chat_id,)
        ).fetchone()

        if not chat:
            return None

        messages = conn.execute("""
            SELECT id, role, content, sources_json,
                   document_filename, created_at
            FROM chat_messages
            WHERE chat_id = ?
            ORDER BY id ASC
        """, (chat_id,)).fetchall()

    result = dict(chat)
    result["messages"] = []

    for message in messages:
        item = dict(message)
        item["sources"] = json.loads(item.pop("sources_json") or "[]")
        result["messages"].append(item)

    return result


def list_chats():
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT
                c.id,
                c.title,
                c.model,
                c.document_filename,
                c.created_at,
                c.updated_at,
                (
                    SELECT content
                    FROM chat_messages m
                    WHERE m.chat_id = c.id
                    ORDER BY m.id DESC
                    LIMIT 1
                ) AS last_message
            FROM chats c
            ORDER BY c.updated_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


def save_chat_message(
    chat_id,
    role,
    content,
    model=None,
    sources=None,
    document_id=None,
    document_filename=None
):
    now = datetime.now().astimezone().isoformat()
    sources_json = json.dumps(sources or [], ensure_ascii=False)

    with get_connection() as conn:
        chat = conn.execute(
            "SELECT id, title FROM chats WHERE id = ?",
            (chat_id,)
        ).fetchone()

        if not chat:
            return None

        conn.execute("""
            INSERT INTO chat_messages (
                chat_id, role, content, sources_json,
                document_filename, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            chat_id,
            role,
            content,
            sources_json,
            document_filename,
            now
        ))

        # Automatically use the first user message as the chat title.
        title = chat["title"]

        if role == "user" and title == "New Chat":
            title = content.strip().replace("\n", " ")[:50]
            if len(content.strip()) > 50:
                title += "..."

        conn.execute("""
            UPDATE chats
            SET title = ?,
                model = COALESCE(?, model),
                document_id = COALESCE(?, document_id),
                document_filename = COALESCE(?, document_filename),
                updated_at = ?
            WHERE id = ?
        """, (
            title,
            model,
            document_id,
            document_filename,
            now,
            chat_id
        ))

    return get_chat(chat_id)


def update_chat_title(chat_id, title):
    clean_title = title.strip()

    if not clean_title:
        return False

    now = datetime.now().astimezone().isoformat()

    with get_connection() as conn:
        cursor = conn.execute("""
            UPDATE chats
            SET title = ?, updated_at = ?
            WHERE id = ?
        """, (clean_title[:100], now, chat_id))

    return cursor.rowcount > 0


def delete_chat(chat_id):
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM chats WHERE id = ?",
            (chat_id,)
        )

    return cursor.rowcount > 0


def clear_all_chats():
    with get_connection() as conn:
        conn.execute("DELETE FROM chat_messages")
        conn.execute("DELETE FROM chats")
