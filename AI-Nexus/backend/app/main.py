from fastapi import UploadFile, File, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from pypdf import PdfReader
from uuid import uuid4
from io import BytesIO
from pathlib import Path
import re
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")  # Load model settings before Ollama imports.

from app.services.rag_service import (
    build_document_chunks,
    retrieve_relevant_chunks,
)

from app.services.ollama_service import (
    get_ollama_models,
    chat_with_ollama,
    compare_models,
)

from app.services.knowledge_base import (
    initialize_knowledge_base,
    save_document,
    list_documents,
    delete_document,
    search_documents,
)

from app.services.arena_history import (
    initialize_database,
    save_comparison,
    get_comparison_history,
    save_quality_rating,
    delete_comparison,
    clear_history,
    get_benchmark_analytics,
)

from app.services.chat_history import (
    initialize_chat_database,
    create_chat,
    get_chat,
    list_chats,
    save_chat_message,
    update_chat_title,
    delete_chat,
    clear_all_chats,
)

# -----------------------------
# Prompt Studio Service
# -----------------------------

from app.services.prompt_studio import (
    initialize_database as initialize_prompt_studio_database,
    save_prompt,
    get_prompt,
    list_prompts,
    update_prompt,
    delete_prompt,
    search_prompts,
)


app = FastAPI(
    title="AI Nexus API",
    description="Offline-First AI Development Studio API",
    version="0.6.0",
)


# -----------------------------
# Initialize SQLite Databases
# -----------------------------

@app.on_event("startup")
def startup_event():
    initialize_database()  # Model Arena database
    initialize_chat_database()
    initialize_knowledge_base()
    initialize_prompt_studio_database()


# -----------------------------
# CORS Configuration
# -----------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# -----------------------------
# Request Schemas
# -----------------------------

class ChatRequest(BaseModel):
    messages: list[dict]
    model: Optional[str] = None
    document_id: Optional[str] = None
    chat_id: Optional[str] = None
    knowledge_base_enabled: bool = False


class CreateChatRequest(BaseModel):
    title: Optional[str] = "New Chat"
    model: Optional[str] = None


class RenameChatRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=100)


class ModelCompareRequest(BaseModel):
    prompt: str
    model_a: str
    model_b: str


class QualityRatingRequest(BaseModel):
    quality_a: int = Field(..., ge=1, le=10)
    quality_b: int = Field(..., ge=1, le=10)


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(default=3, ge=1, le=20)


# -----------------------------
# Prompt Studio Request Schemas
# -----------------------------

class PromptCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    content: str = Field(..., min_length=1)
    category: str = Field(default="General", max_length=100)
    description: str = Field(default="", max_length=500)


class PromptUpdateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    content: str = Field(..., min_length=1)
    category: str = Field(default="General", max_length=100)
    description: str = Field(default="", max_length=500)


class PromptTestRequest(BaseModel):
    prompt_id: str
    variables: dict[str, str] = Field(default_factory=dict)
    model: Optional[str] = None


# -----------------------------
# Temporary Uploaded PDF Storage
# -----------------------------

uploaded_documents = {}

MAX_PDF_SIZE = 10 * 1024 * 1024  # 10 MB


# -----------------------------
# Basic API Routes
# -----------------------------

@app.get("/")
def root():
    return {
        "message": "Welcome to AI Nexus API",
        "status": "running",
        "version": "0.6.0"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "application": "AI Nexus",
        "backend": "FastAPI",
        "ai_engine": "Ollama"
    }


@app.get("/api/info")
def get_info():
    return {
        "name": "AI Nexus",
        "version": "0.6.0",
        "description": "Offline-First AI Development Studio",
        "features": [
            "Local AI Chat",
            "Model Management",
            "Persistent Chat History",
            "Chat Rename and Delete",
            "PDF Upload",
            "PDF Question Answering",
            "Local RAG",
            "Semantic Retrieval",
            "Retrieved Source Transparency",
            "Relevance Scores",
            "Model Arena",
            "Parallel Model Comparison",
            "SQLite Benchmark History",
            "Benchmark History Management",
            "Benchmark Analytics",
            "Benchmark Quality Scoring",
            "Model Quality Leaderboard",
            "Persistent Knowledge Base",
            "Permanent PDF Storage",
            "Knowledge Base Search",
            "Multi-Document Knowledge Storage",
            "Prompt Studio",
            "Prompt Library",
            "Prompt Search",
            "Prompt Categories",
            "Prompt CRUD Management",
            "Prompt Testing Playground"
        ]
    }


# -----------------------------
# Model Management
# -----------------------------

@app.get("/api/models")
def list_models():
    try:
        return {
            "models": get_ollama_models()
        }
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )


# -----------------------------
# Chat History API
# -----------------------------

@app.post("/api/chats")
def create_new_chat(request: CreateChatRequest):
    try:
        chat = create_chat(
            title=request.title or "New Chat",
            model=request.model
        )
        return chat
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to create chat: {str(e)}"
        )


@app.get("/api/chats")
def get_all_chats():
    try:
        chats = list_chats()

        return {
            "count": len(chats),
            "chats": chats
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve chats: {str(e)}"
        )


@app.get("/api/chats/{chat_id}")
def get_chat_by_id(chat_id: str):
    try:
        chat = get_chat(chat_id)

        if chat is None:
            raise HTTPException(
                status_code=404,
                detail="Chat not found."
            )

        return chat

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve chat: {str(e)}"
        )


@app.put("/api/chats/{chat_id}/title")
def rename_chat(chat_id: str, request: RenameChatRequest):
    try:
        success = update_chat_title(
            chat_id,
            request.title
        )

        if not success:
            raise HTTPException(
                status_code=404,
                detail="Chat not found."
            )

        return {
            "message": "Chat renamed successfully.",
            "chat_id": chat_id,
            "title": request.title.strip(),
            "updated": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to rename chat: {str(e)}"
        )


@app.delete("/api/chats/{chat_id}")
def remove_chat(chat_id: str):
    try:
        success = delete_chat(chat_id)

        if not success:
            raise HTTPException(
                status_code=404,
                detail="Chat not found."
            )

        return {
            "message": "Chat deleted successfully.",
            "chat_id": chat_id,
            "deleted": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to delete chat: {str(e)}"
        )


@app.delete("/api/chats")
def remove_all_chats():
    try:
        clear_all_chats()

        return {
            "message": "All chats cleared successfully.",
            "deleted": True
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to clear chats: {str(e)}"
        )


# -----------------------------
# Temporary PDF Upload and RAG
# -----------------------------

@app.post("/api/rag/upload")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="No filename provided."
        )

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    contents = await file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty."
        )

    if len(contents) > MAX_PDF_SIZE:
        raise HTTPException(
            status_code=413,
            detail="PDF file exceeds the 10 MB limit."
        )

    try:
        reader = PdfReader(BytesIO(contents))

        if reader.is_encrypted:
            raise HTTPException(
                status_code=400,
                detail="Password-protected PDFs are not supported."
            )

        extracted_text = "\n".join(
            page.extract_text() or ""
            for page in reader.pages
        ).strip()

        if not extracted_text:
            raise HTTPException(
                status_code=400,
                detail="No readable text found in PDF. Scanned PDFs are not supported."
            )

        knowledge_base = build_document_chunks(
            extracted_text
        )

        document_id = str(uuid4())

        uploaded_documents[document_id] = {
            "filename": file.filename,
            "text": extracted_text,
            "pages": len(reader.pages),
            "chunks": knowledge_base
        }

        return {
            "message": "PDF uploaded and processed successfully.",
            "document_id": document_id,
            "filename": file.filename,
            "characters": len(extracted_text),
            "pages": len(reader.pages),
            "chunks": len(knowledge_base)
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"PDF processing failed: {str(e)}"
        )


# -----------------------------
# Remove Temporary Uploaded PDF
# -----------------------------

@app.delete("/api/rag/document/{document_id}")
def remove_pdf(document_id: str):
    if document_id not in uploaded_documents:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    del uploaded_documents[document_id]

    return {
        "message": "PDF removed successfully.",
        "deleted": True
    }


# -----------------------------
# Persistent Knowledge Base API
# -----------------------------

@app.post("/api/knowledge/upload")
async def upload_knowledge_document(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="No filename provided."
        )

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    contents = await file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty."
        )

    if len(contents) > MAX_PDF_SIZE:
        raise HTTPException(
            status_code=413,
            detail="PDF file exceeds the 10 MB limit."
        )

    try:
        reader = PdfReader(BytesIO(contents))

        if reader.is_encrypted:
            raise HTTPException(
                status_code=400,
                detail="Password-protected PDFs are not supported."
            )

        extracted_text = "\n".join(
            page.extract_text() or ""
            for page in reader.pages
        ).strip()

        if not extracted_text:
            raise HTTPException(
                status_code=400,
                detail="No readable text found. Scanned PDFs are not supported."
            )

        saved_document = save_document(
            filename=file.filename,
            pdf_bytes=contents,
            extracted_text=extracted_text
        )

        return {
            "message": "PDF saved permanently to Knowledge Base.",
            "document": saved_document
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Knowledge Base upload failed: {str(e)}"
        )


@app.get("/api/knowledge/documents")
def get_knowledge_documents():
    try:
        documents = list_documents()

        return {
            "count": len(documents),
            "documents": documents
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve Knowledge Base documents: {str(e)}"
        )


@app.delete("/api/knowledge/documents/{document_id}")
def remove_knowledge_document(document_id: str):
    try:
        deleted = delete_document(document_id)

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Knowledge Base document not found."
            )

        return {
            "message": "Knowledge Base document deleted successfully.",
            "document_id": document_id,
            "deleted": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to delete Knowledge Base document: {str(e)}"
        )


@app.post("/api/knowledge/search")
def search_knowledge_base(request: KnowledgeSearchRequest):
    query = request.query.strip()

    if not query:
        raise HTTPException(
            status_code=400,
            detail="Search query cannot be empty."
        )

    try:
        results = search_documents(
            query=query,
            top_k=request.top_k
        )

        return {
            "query": query,
            "count": len(results),
            "results": results
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Knowledge Base search failed: {str(e)}"
        )


# -----------------------------
# Prompt Studio API
# -----------------------------

# Create / Save Prompt

@app.post("/api/prompts")
def create_prompt(request: PromptCreateRequest):
    title = request.title.strip()
    content = request.content.strip()
    category = request.category.strip() or "General"
    description = request.description.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Prompt title cannot be empty."
        )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Prompt content cannot be empty."
        )

    try:
        prompt = save_prompt(
            title=title,
            content=content,
            category=category,
            description=description
        )

        return {
            "message": "Prompt saved successfully.",
            "prompt": prompt
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to save prompt: {str(e)}"
        )


# List All Prompts

@app.get("/api/prompts")
def get_all_prompts():
    try:
        prompts = list_prompts()

        return {
            "count": len(prompts),
            "prompts": prompts
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve prompts: {str(e)}"
        )


# Search Prompts
# This route must be placed before /api/prompts/{prompt_id}

@app.get("/api/prompts/search")
def find_prompts(q: str = ""):
    query = q.strip()

    try:
        if query:
            results = search_prompts(query)
        else:
            results = list_prompts()

        return {
            "query": query,
            "count": len(results),
            "prompts": results
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Prompt search failed: {str(e)}"
        )


# Get Single Prompt

@app.get("/api/prompts/{prompt_id}")
def get_prompt_by_id(prompt_id: str):
    try:
        prompt = get_prompt(prompt_id)

        if prompt is None:
            raise HTTPException(
                status_code=404,
                detail="Prompt not found."
            )

        return prompt

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve prompt: {str(e)}"
        )


# Update Prompt

@app.put("/api/prompts/{prompt_id}")
def edit_prompt(
    prompt_id: str,
    request: PromptUpdateRequest
):
    title = request.title.strip()
    content = request.content.strip()
    category = request.category.strip() or "General"
    description = request.description.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Prompt title cannot be empty."
        )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Prompt content cannot be empty."
        )

    try:
        existing_prompt = get_prompt(prompt_id)

        if existing_prompt is None:
            raise HTTPException(
                status_code=404,
                detail="Prompt not found."
            )

        success = update_prompt(
            prompt_id=prompt_id,
            title=title,
            content=content,
            category=category,
            description=description
        )

        if not success:
            raise HTTPException(
                status_code=404,
                detail="Prompt could not be updated."
            )

        updated_prompt = get_prompt(prompt_id)

        return {
            "message": "Prompt updated successfully.",
            "prompt": updated_prompt,
            "updated": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to update prompt: {str(e)}"
        )


# Delete Prompt

@app.delete("/api/prompts/{prompt_id}")
def remove_prompt(prompt_id: str):
    try:
        existing_prompt = get_prompt(prompt_id)

        if existing_prompt is None:
            raise HTTPException(
                status_code=404,
                detail="Prompt not found."
            )

        success = delete_prompt(prompt_id)

        if not success:
            raise HTTPException(
                status_code=404,
                detail="Prompt could not be deleted."
            )

        return {
            "message": "Prompt deleted successfully.",
            "prompt_id": prompt_id,
            "deleted": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to delete prompt: {str(e)}"
        )


# -----------------------------
# Prompt Testing Playground API
# -----------------------------

@app.post("/api/prompts/test")
def test_prompt(request: PromptTestRequest):
    try:
        # Retrieve the saved prompt
        saved_prompt = get_prompt(request.prompt_id)

        if saved_prompt is None:
            raise HTTPException(
                status_code=404,
                detail="Prompt not found."
            )

        prompt_content = saved_prompt["content"]

        # Replace {{variable}} placeholders with user-provided values
        def replace_variable(match):
            variable_name = match.group(1).strip()
            return request.variables.get(variable_name, match.group(0))

        filled_prompt = re.sub(
            r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}",
            replace_variable,
            prompt_content
        )

        # Check that requested model is installed, if specified
        selected_model = request.model

        if selected_model:
            available_models = get_ollama_models()
            installed_model_names = [
                model["name"] for model in available_models
            ]

            if selected_model not in installed_model_names:
                raise HTTPException(
                    status_code=400,
                    detail=f"Model '{selected_model}' is not installed locally."
                )

        # Send the filled prompt to Ollama
        response = chat_with_ollama(
            [{"role": "user", "content": filled_prompt}],
            selected_model
        )

        return {
            "message": "Prompt tested successfully.",
            "prompt_id": request.prompt_id,
            "prompt_title": saved_prompt["title"],
            "filled_prompt": filled_prompt,
            "response": response,
            "model": selected_model or "qwen2.5:1.5b"
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Prompt testing failed: {str(e)}"
        )


# -----------------------------
# AI Chat with Local RAG + Persistence
# -----------------------------

@app.post("/api/chat")
def chat(request: ChatRequest):

    if not request.messages:
        raise HTTPException(
            status_code=400,
            detail="Conversation messages cannot be empty."
        )

    for msg in request.messages:
        if not isinstance(msg, dict):
            raise HTTPException(
                status_code=400,
                detail="Each message must be an object."
            )

        if msg.get("role") not in ["user", "assistant", "system"]:
            raise HTTPException(
                status_code=400,
                detail="Invalid message role."
            )

        if not isinstance(msg.get("content"), str) or not msg["content"].strip():
            raise HTTPException(
                status_code=400,
                detail="Message content cannot be empty."
            )

    if not any(msg["role"] == "user" for msg in request.messages):
        raise HTTPException(
            status_code=400,
            detail="Conversation must contain a user message."
        )

    try:
        available_models = get_ollama_models()

        installed_model_names = [
            model["name"] for model in available_models
        ]

        selected_model = request.model

        if selected_model and selected_model not in installed_model_names:
            raise HTTPException(
                status_code=400,
                detail=f"Model '{selected_model}' is not installed locally."
            )

        chat_messages = list(request.messages)

        retrieved_sources = []
        document_filename = None
        document = None
        knowledge_base_used = False

        # =================================
        # Permanent Knowledge Base Retrieval
        # =================================

        if request.knowledge_base_enabled:

            latest_question = next(
                (
                    msg["content"]
                    for msg in reversed(request.messages)
                    if msg["role"] == "user"
                ),
                ""
            )

            kb_results = search_documents(
                query=latest_question,
                top_k=3
            )

            if kb_results:

                knowledge_base_used = True

                kb_context = "\n\n".join(
                    result["text"]
                    for result in kb_results
                )

                for result in kb_results:
                    retrieved_sources.append({
                        "rank": len(retrieved_sources) + 1,
                        "filename": result["filename"],
                        "document_id": result["document_id"],
                        "score": round(
                            float(result.get("score", 0.0)), 4
                        ),
                        "text": result["text"],
                        "source_type": "knowledge_base"
                    })

                kb_system_prompt = {
                    "role": "system",
                    "content": (
                        "You are AI Nexus, an intelligent assistant with "
                        "access to a permanent document knowledge base.\n\n"
                        "IMPORTANT INSTRUCTIONS:\n"
                        "1. The retrieved document context below is "
                        "provided to you directly.\n"
                        "2. You MUST read and use this context to answer "
                        "the user's question.\n"
                        "3. Never claim that the knowledge base is empty "
                        "when context is provided.\n"
                        "4. Summarize or answer using the retrieved "
                        "information.\n"
                        "5. If the context does not contain the answer, "
                        "say so honestly.\n"
                        "6. Do not ignore the retrieved document context.\n\n"
                        "=== RETRIEVED DOCUMENT CONTEXT ===\n"
                        f"{kb_context}\n"
                        "=== END DOCUMENT CONTEXT ==="
                    )
                }

                chat_messages.insert(0, kb_system_prompt)

        # =================================
        # Existing Temporary PDF RAG
        # =================================

        if request.document_id:

            document = uploaded_documents.get(
                request.document_id
            )

            if document is None:
                raise HTTPException(
                    status_code=404,
                    detail="Uploaded PDF not found. Please upload it again."
                )

            document_filename = document["filename"]

            latest_question = next(
                (
                    msg["content"]
                    for msg in reversed(request.messages)
                    if msg["role"] == "user"
                ),
                ""
            )

            relevant_chunks = retrieve_relevant_chunks(
                latest_question,
                document["chunks"],
                top_k=3
            )

            for index, chunk in enumerate(relevant_chunks, start=1):
                retrieved_sources.append({
                    "rank": index,
                    "filename": document["filename"],
                    "score": round(
                        float(chunk.get("score", 0.0)), 4
                    ),
                    "text": chunk["text"]
                })

            retrieved_text = "\n\n".join(
                chunk["text"] for chunk in relevant_chunks
            )

            pdf_system_prompt = {
                "role": "system",
                "content": (
                    "You are AI Nexus Local RAG Assistant. Answer the "
                    "user's question using the retrieved PDF context below. "
                    "Prioritize the document when answering questions "
                    "about it. If the answer is not available in the "
                    "retrieved context, say that clearly. Do not invent facts.\n\n"
                    f"PDF filename: {document['filename']}\n\n"
                    "Retrieved PDF context:\n"
                    f"{retrieved_text}"
                )
            }

            chat_messages.insert(
                0,
                pdf_system_prompt
            )

        # =================================
        # Generate Response
        # =================================

        response = chat_with_ollama(
            chat_messages,
            selected_model
        )

        # Find latest user message
        latest_user_message = next(
            (
                msg["content"]
                for msg in reversed(request.messages)
                if msg["role"] == "user"
            ),
            ""
        )

        # =================================
        # Chat Persistence
        # =================================

        active_chat_id = request.chat_id

        if active_chat_id:

            existing_chat = get_chat(active_chat_id)

            if existing_chat is None:
                raise HTTPException(
                    status_code=404,
                    detail="Chat not found."
                )

        else:

            new_chat = create_chat(
                title="New Chat",
                model=selected_model
            )

            active_chat_id = new_chat["id"]

        # Save user message
        save_chat_message(
            chat_id=active_chat_id,
            role="user",
            content=latest_user_message,
            model=selected_model,
            document_id=request.document_id,
            document_filename=document_filename
        )

        # Save assistant response
        save_chat_message(
            chat_id=active_chat_id,
            role="assistant",
            content=response,
            model=selected_model,
            sources=retrieved_sources,
            document_id=request.document_id,
            document_filename=document_filename
        )

        return {
            "response": response,
            "model": selected_model or "qwen2.5:1.5b",
            "messages_received": len(request.messages),
            "document_attached": bool(request.document_id),
            "document_filename": document_filename,
            "knowledge_base_used": knowledge_base_used,
            "sources": retrieved_sources,
            "chat_id": active_chat_id
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )


# -----------------------------
# Model Arena Comparison
# -----------------------------

@app.post("/api/arena/compare")
def arena_compare(request: ModelCompareRequest):
    prompt = request.prompt.strip()

    if not prompt:
        raise HTTPException(
            status_code=400,
            detail="Prompt cannot be empty."
        )

    try:
        available_models = get_ollama_models()

        installed_names = [
            model["name"] for model in available_models
        ]

        if request.model_a not in installed_names:
            raise HTTPException(
                status_code=400,
                detail=f"Model A is not installed: {request.model_a}"
            )

        if request.model_b not in installed_names:
            raise HTTPException(
                status_code=400,
                detail=f"Model B is not installed: {request.model_b}"
            )

        result = compare_models(
            prompt,
            request.model_a,
            request.model_b
        )

        history_id = save_comparison(
            prompt,
            result["results"],
            result["faster_model"]
        )

        return {
            "history_id": history_id,
            "prompt": prompt,
            "results": result["results"],
            "faster_model": result["faster_model"],
            "saved_to_history": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )


# -----------------------------
# Save Benchmark Quality Ratings
# -----------------------------

@app.put("/api/arena/history/{comparison_id}/quality")
def rate_arena_comparison(
    comparison_id: int,
    request: QualityRatingRequest
):
    try:
        history = get_comparison_history(
            limit=100000
        )

        comparison = next(
            (
                item for item in history
                if item["id"] == comparison_id
            ),
            None
        )

        if comparison is None:
            raise HTTPException(
                status_code=404,
                detail="Comparison history not found."
            )

        rating_result = save_quality_rating(
            comparison_id,
            request.quality_a,
            request.quality_b
        )

        if rating_result is None:
            raise HTTPException(
                status_code=404,
                detail="Could not save quality rating."
            )

        if request.quality_a > request.quality_b:
            winner_model = comparison["model_a"]

        elif request.quality_b > request.quality_a:
            winner_model = comparison["model_b"]

        else:
            winner_model = "tie"

        return {
            "message": "Quality ratings saved successfully.",
            "comparison_id": comparison_id,
            "model_a": comparison["model_a"],
            "model_b": comparison["model_b"],
            "quality_a": request.quality_a,
            "quality_b": request.quality_b,
            "quality_winner": rating_result["quality_winner"],
            "quality_winner_model": winner_model,
            "saved": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to save quality rating: {str(e)}"
        )


# -----------------------------
# Get Model Arena History
# -----------------------------

@app.get("/api/arena/history")
def arena_history():
    try:
        history = get_comparison_history()

        return {
            "count": len(history),
            "history": history
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to retrieve benchmark history: {str(e)}"
        )


# -----------------------------
# Benchmark Analytics
# -----------------------------

@app.get("/api/arena/analytics")
def arena_analytics():
    try:
        return get_benchmark_analytics()

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )


# -----------------------------
# Delete Single Comparison
# -----------------------------

@app.delete("/api/arena/history/{comparison_id}")
def delete_arena_comparison(comparison_id: int):
    try:
        history = get_comparison_history(
            limit=100000
        )

        if not any(
            item["id"] == comparison_id
            for item in history
        ):
            raise HTTPException(
                status_code=404,
                detail="Comparison history not found."
            )

        delete_comparison(comparison_id)

        return {
            "message": "Comparison deleted successfully.",
            "deleted_id": comparison_id
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=str(e)
        )


# -----------------------------
# Clear All Comparison History
# -----------------------------

@app.delete("/api/arena/history")
def clear_arena_history():
    try:
        clear_history()

        return {
            "message": "All benchmark history cleared successfully.",
            "deleted": True
        }

    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to clear benchmark history: {str(e)}"
        )