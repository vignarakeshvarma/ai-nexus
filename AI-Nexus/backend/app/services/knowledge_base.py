import sqlite3
import json
from pathlib import Path
from uuid import uuid4
from datetime import datetime

from app.services.rag_service import (
    chunk_text,
    generate_embeddings,
    cosine_similarity,
)

# --------------------------------------------------
# Paths
# --------------------------------------------------

# This file is inside backend/app/services/
# parents[2] points to the backend folder.

BASE_DIR = Path(__file__).resolve().parents[2]

DB_PATH = BASE_DIR / "knowledge_base.db"
DOCUMENTS_DIR = BASE_DIR / "knowledge_documents"


# --------------------------------------------------
# Database Connection
# --------------------------------------------------

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


# --------------------------------------------------
# Initialize Persistent Knowledge Base
# --------------------------------------------------

def initialize_knowledge_base():
    DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)

    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS knowledge_documents (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                characters INTEGER NOT NULL DEFAULT 0,
                chunk_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
        """)

        conn.execute("""
            CREATE TABLE IF NOT EXISTS knowledge_chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                document_id TEXT NOT NULL,
                chunk_index INTEGER NOT NULL,
                text TEXT NOT NULL,
                embedding_json TEXT NOT NULL,
                FOREIGN KEY (document_id)
                    REFERENCES knowledge_documents(id)
                    ON DELETE CASCADE
            )
        """)

        conn.execute("""
            CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_document_id
            ON knowledge_chunks(document_id)
        """)


# --------------------------------------------------
# Save PDF Permanently
# --------------------------------------------------

def save_document(filename: str, pdf_bytes: bytes, extracted_text: str):
    if not extracted_text.strip():
        raise ValueError("The PDF contains no readable text.")
    # Fix invalid Unicode surrogate characters extracted from PDFs
    extracted_text = extracted_text.encode(
    "utf-8", errors="replace"
    ).decode("utf-8") 

    document_id = str(uuid4())
    stored_filename = f"{document_id}.pdf"
    file_path = DOCUMENTS_DIR / stored_filename

    chunks = chunk_text(extracted_text)

    if not chunks:
        raise ValueError("Unable to create document chunks.")

    # Generate local embeddings using Ollama
    embeddings = generate_embeddings(chunks)

    if len(chunks) != len(embeddings):
        raise RuntimeError("Embedding count does not match chunk count.")

    now = datetime.now().astimezone().isoformat()

    # Save the original PDF file
    DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)
    file_path.write_bytes(pdf_bytes)

    try:
        with get_connection() as conn:
            conn.execute("""
                INSERT INTO knowledge_documents (
                    id, filename, stored_filename,
                    characters, chunk_count, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                document_id,
                filename,
                stored_filename,
                len(extracted_text),
                len(chunks),
                now,
            ))

            conn.executemany("""
                INSERT INTO knowledge_chunks (
                    document_id, chunk_index, text, embedding_json
                )
                VALUES (?, ?, ?, ?)
            """, [
                (
                    document_id,
                    index,
                    chunk,
                    json.dumps(embedding),
                )
                for index, (chunk, embedding) in enumerate(
                    zip(chunks, embeddings)
                )
            ])

    except Exception:
        # If database saving fails, remove the PDF to avoid orphaned files.
        if file_path.exists():
            file_path.unlink()
        raise

    return get_document(document_id)


# --------------------------------------------------
# List Saved Documents
# --------------------------------------------------

def list_documents():
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT id, filename, characters,
                   chunk_count, created_at
            FROM knowledge_documents
            ORDER BY created_at DESC
        """).fetchall()

    return [dict(row) for row in rows]


# --------------------------------------------------
# Get One Document
# --------------------------------------------------

def get_document(document_id: str):
    with get_connection() as conn:
        row = conn.execute("""
            SELECT id, filename, stored_filename,
                   characters, chunk_count, created_at
            FROM knowledge_documents
            WHERE id = ?
        """, (document_id,)).fetchone()

    return dict(row) if row else None


# --------------------------------------------------
# Delete Saved Document
# --------------------------------------------------

def delete_document(document_id: str):
    document = get_document(document_id)

    if not document:
        return False

    file_path = DOCUMENTS_DIR / document["stored_filename"]

    # Delete database record; chunks are deleted via cascade.
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM knowledge_documents WHERE id = ?",
            (document_id,)
        )

    # Delete permanent PDF file.
    if file_path.exists():
        file_path.unlink()

    return True


# --------------------------------------------------
# Search Across All Saved Documents
# --------------------------------------------------

def search_documents(query: str, top_k: int = 3):
    if not query.strip():
        return []

    # Generate the query embedding only once.
    query_embedding = generate_embeddings([query])[0]

    scored_chunks = []

    with get_connection() as conn:
        rows = conn.execute("""
            SELECT
                kc.document_id,
                kc.chunk_index,
                kc.text,
                kc.embedding_json,
                kd.filename
            FROM knowledge_chunks kc
            JOIN knowledge_documents kd
                ON kd.id = kc.document_id
        """).fetchall()

    for row in rows:
        stored_embedding = json.loads(row["embedding_json"])

        score = cosine_similarity(
            query_embedding,
            stored_embedding,
        )

        scored_chunks.append({
            "document_id": row["document_id"],
            "rank": 0,
            "filename": row["filename"],
            "chunk_index": row["chunk_index"],
            "score": score,
            "text": row["text"],
        })

    scored_chunks.sort(
        key=lambda item: item["score"],
        reverse=True,
    )

    results = scored_chunks[:top_k]

    for rank, result in enumerate(results, start=1):
        result["rank"] = rank

    return results