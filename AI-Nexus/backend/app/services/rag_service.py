
import requests
import math

OLLAMA_URL = "http://localhost:11434"
EMBED_MODEL = "nomic-embed-text"

CHUNK_SIZE = 800
CHUNK_OVERLAP = 150


# -----------------------------
# Split PDF text into chunks
# -----------------------------

def chunk_text(text: str):
    chunks = []

    start = 0
    text_length = len(text)

    while start < text_length:
        end = start + CHUNK_SIZE
        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        start += CHUNK_SIZE - CHUNK_OVERLAP

    return chunks


# -----------------------------
# Generate Local Embeddings
# -----------------------------

def generate_embeddings(texts: list[str]):
    try:
        response = requests.post(
            f"{OLLAMA_URL}/api/embed",
            json={
                "model": EMBED_MODEL,
                "input": texts
            },
            timeout=120
        )

        response.raise_for_status()

        data = response.json()

        return data["embeddings"]

    except requests.exceptions.RequestException as e:
        raise RuntimeError(
            f"Ollama embedding request failed: {str(e)}"
        )


# -----------------------------
# Cosine Similarity
# -----------------------------

def cosine_similarity(vector_a, vector_b):
    dot_product = sum(
        a * b for a, b in zip(vector_a, vector_b)
    )

    magnitude_a = math.sqrt(
        sum(a * a for a in vector_a)
    )

    magnitude_b = math.sqrt(
        sum(b * b for b in vector_b)
    )

    if magnitude_a == 0 or magnitude_b == 0:
        return 0.0

    return dot_product / (magnitude_a * magnitude_b)


# -----------------------------
# Build Document Knowledge Base
# -----------------------------

def build_document_chunks(text: str):
    chunks = chunk_text(text)

    if not chunks:
        return []

    embeddings = generate_embeddings(chunks)

    knowledge_base = []

    for chunk, embedding in zip(chunks, embeddings):
        knowledge_base.append({
            "text": chunk,
            "embedding": embedding
        })

    return knowledge_base


# -----------------------------
# Retrieve Relevant Chunks
# -----------------------------

def retrieve_relevant_chunks(
    query: str,
    knowledge_base: list,
    top_k: int = 3
):
    if not knowledge_base:
        return []

    query_embedding = generate_embeddings([query])[0]

    scored_chunks = []

    for item in knowledge_base:
        score = cosine_similarity(
            query_embedding,
            item["embedding"]
        )

        scored_chunks.append({
            "text": item["text"],
            "score": score
        })

    scored_chunks.sort(
        key=lambda item: item["score"],
        reverse=True
    )

    return scored_chunks[:top_k]
