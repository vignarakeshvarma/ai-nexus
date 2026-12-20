
import sqlite3
from pathlib import Path

# Database file stored inside the backend folder
BASE_DIR = Path(__file__).resolve().parents[2]
DB_PATH = BASE_DIR / "arena_history.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def initialize_database():
    """Create benchmark history and safely migrate existing databases."""

    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS arena_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                prompt TEXT NOT NULL,
                model_a TEXT NOT NULL,
                model_b TEXT NOT NULL,
                response_a TEXT,
                response_b TEXT,
                time_a REAL,
                time_b REAL,
                faster_model TEXT,
                quality_a INTEGER,
                quality_b INTEGER,
                quality_winner TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Safely add quality columns if this is an older database.
        existing_columns = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(arena_history)").fetchall()
        }

        migrations = {
            "quality_a": "INTEGER",
            "quality_b": "INTEGER",
            "quality_winner": "TEXT",
        }

        for column, column_type in migrations.items():
            if column not in existing_columns:
                conn.execute(
                    f"ALTER TABLE arena_history ADD COLUMN {column} {column_type}"
                )

        conn.commit()


def save_comparison(prompt, results, faster_model):
    """Save a completed model comparison into SQLite."""

    result_a = results[0]
    result_b = results[1]

    with get_connection() as conn:
        cursor = conn.execute("""
            INSERT INTO arena_history (
                prompt,
                model_a,
                model_b,
                response_a,
                response_b,
                time_a,
                time_b,
                faster_model,
                quality_a,
                quality_b,
                quality_winner
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL)
        """, (
            prompt,
            result_a["model"],
            result_b["model"],
            result_a.get("response", ""),
            result_b.get("response", ""),
            result_a.get("time_seconds", 0),
            result_b.get("time_seconds", 0),
            faster_model
        ))

        conn.commit()
        return cursor.lastrowid


def save_quality_rating(comparison_id, quality_a, quality_b):
    """Save quality ratings and determine the quality winner."""

    if not (1 <= quality_a <= 10 and 1 <= quality_b <= 10):
        raise ValueError("Quality ratings must be between 1 and 10.")

    if quality_a > quality_b:
        quality_winner = "model_a"
    elif quality_b > quality_a:
        quality_winner = "model_b"
    else:
        quality_winner = "tie"

    with get_connection() as conn:
        cursor = conn.execute("""
            UPDATE arena_history
            SET quality_a = ?,
                quality_b = ?,
                quality_winner = ?
            WHERE id = ?
        """, (
            quality_a,
            quality_b,
            quality_winner,
            comparison_id
        ))

        conn.commit()

        if cursor.rowcount == 0:
            return None

        return {
            "id": comparison_id,
            "quality_a": quality_a,
            "quality_b": quality_b,
            "quality_winner": quality_winner,
        }


def get_comparison_history(limit=50):
    """Retrieve recent benchmark comparisons."""

    with get_connection() as conn:
        cursor = conn.execute("""
            SELECT *
            FROM arena_history
            ORDER BY id DESC
            LIMIT ?
        """, (limit,))

        return [dict(row) for row in cursor.fetchall()]


def delete_comparison(comparison_id):
    """Delete a comparison by its ID."""

    with get_connection() as conn:
        conn.execute(
            "DELETE FROM arena_history WHERE id = ?",
            (comparison_id,)
        )
        conn.commit()


def clear_history():
    """Delete all saved benchmark history."""

    with get_connection() as conn:
        conn.execute("DELETE FROM arena_history")
        conn.commit()


def get_benchmark_analytics():
    history = get_comparison_history(limit=100000)

    total_comparisons = len(history)
    model_stats = {}

    for item in history:
        models = [
            {
                "name": item["model_a"],
                "time": item["time_a"],
                "quality": item.get("quality_a"),
            },
            {
                "name": item["model_b"],
                "time": item["time_b"],
                "quality": item.get("quality_b"),
            },
        ]

        for model in models:
            name = model["name"]

            if name not in model_stats:
                model_stats[name] = {
                    "total_runs": 0,
                    "wins": 0,
                    "total_time": 0.0,
                    "rated_runs": 0,
                    "total_quality": 0.0,
                    "quality_wins": 0,
                }

            model_stats[name]["total_runs"] += 1
            model_stats[name]["total_time"] += model["time"] or 0

            quality = model["quality"]
            if quality is not None:
                model_stats[name]["rated_runs"] += 1
                model_stats[name]["total_quality"] += quality

        faster_model = item.get("faster_model")

        if faster_model and faster_model in model_stats:
            model_stats[faster_model]["wins"] += 1

        quality_winner = item.get("quality_winner")

        if quality_winner == "model_a":
            winner_name = item["model_a"]
            if winner_name in model_stats:
                model_stats[winner_name]["quality_wins"] += 1

        elif quality_winner == "model_b":
            winner_name = item["model_b"]
            if winner_name in model_stats:
                model_stats[winner_name]["quality_wins"] += 1

    analytics = []

    for name, stats in model_stats.items():
        average_time = (
            stats["total_time"] / stats["total_runs"]
            if stats["total_runs"] > 0
            else 0
        )

        average_quality = (
            stats["total_quality"] / stats["rated_runs"]
            if stats["rated_runs"] > 0
            else None
        )

        analytics.append({
            "model": name,
            "total_runs": stats["total_runs"],
            "wins": stats["wins"],
            "average_time_seconds": round(average_time, 3),
            "total_time_seconds": round(stats["total_time"], 3),
            "rated_runs": stats["rated_runs"],
            "average_quality": (
                round(average_quality, 2)
                if average_quality is not None
                else None
            ),
            "quality_wins": stats["quality_wins"],
        })

    analytics.sort(
        key=lambda item: (
            item["wins"],
            item["quality_wins"],
        ),
        reverse=True,
    )

    fastest_model = (
        min(analytics, key=lambda item: item["average_time_seconds"])
        if analytics
        else None
    )

    quality_leader = (
        max(
            [item for item in analytics if item["average_quality"] is not None],
            key=lambda item: item["average_quality"],
        )
        if any(item["average_quality"] is not None for item in analytics)
        else None
    )

    return {
        "total_comparisons": total_comparisons,
        "models_count": len(analytics),
        "fastest_model": fastest_model,
        "quality_leader": quality_leader,
        "model_stats": analytics,
    }
