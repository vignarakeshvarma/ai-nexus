
import "./AIChat.css";
import { useEffect, useRef, useState } from "react";
import {
  Send,
  Bot,
  User,
  Loader2,
  Plus,
  RefreshCw,
  Paperclip,
  FileText,
  X,
  ChevronDown,
  BookOpen,
  Sparkles,
  MessageSquare,
  Pencil,
  Trash2,
  History,
} from "lucide-react";

type RAGSource = {
  rank: number;
  filename: string;
  score: number;
  text: string;
  document_id?: string;
  source_type?: "knowledge_base" | "rag" | string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: RAGSource[];
  document_filename?: string | null;
};

type OllamaModel = {
  name: string;
};

type UploadedDocument = {
  document_id: string;
  filename: string;
  characters: number;
};

type ChatHistoryItem = {
  id: string;
  title: string;
  model?: string | null;
  document_filename?: string | null;
  last_message?: string | null;
  created_at?: string;
  updated_at?: string;
};

const API = "http://127.0.0.1:8000/api";

export default function AIChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [models, setModels] = useState<OllamaModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [modelError, setModelError] = useState("");

  const [document, setDocument] = useState<UploadedDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [chats, setChats] = useState<ChatHistoryItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [archivedDocumentName, setArchivedDocumentName] = useState("");

  // Permanent Knowledge Base
  const [knowledgeBaseEnabled, setKnowledgeBaseEnabled] = useState(false);
  const [knowledgeBaseCount, setKnowledgeBaseCount] = useState(0);
  const [knowledgeBaseLoading, setKnowledgeBaseLoading] = useState(true);
  const [knowledgeBaseError, setKnowledgeBaseError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load Ollama models
  useEffect(() => {
    async function loadModels() {
      try {
        const response = await fetch(`${API}/models`);

        if (!response.ok) {
          throw new Error("Failed to fetch models");
        }

        const data = await response.json();
        const allModels: OllamaModel[] = data.models || [];

        const chatModels = allModels.filter((model) => model.name === "qwen2.5:1.5b");

        setModels(chatModels);

        if (chatModels.length > 0) {
          setSelectedModel(chatModels[0].name);
        } else {
          setModelError(
            "Qwen 2.5 1.5B is missing. Run: ollama pull qwen2.5:1.5b"
          );
        }
      } catch (error) {
        console.error("Model loading error:", error);
        setModelError(
          "Unable to load Ollama models. Check that the backend is running."
        );
      }
    }

    loadModels();
  }, []);

  // Load Permanent Knowledge Base document count
  async function refreshKnowledgeBase() {
    try {
      setKnowledgeBaseError("");

      const response = await fetch(`${API}/knowledge/documents`);

      if (!response.ok) {
        throw new Error("Unable to load Knowledge Base documents.");
      }

      const data = await response.json();

      const documents = Array.isArray(data)
        ? data
        : data.documents || data.items || [];

      const count =
        data.count ??
        data.total ??
        data.document_count ??
        documents.length;

      setKnowledgeBaseCount(Number(count) || 0);
    } catch (error) {
      console.error("Knowledge Base loading error:", error);
      setKnowledgeBaseError(
        error instanceof Error
          ? error.message
          : "Knowledge Base status unavailable."
      );
    } finally {
      setKnowledgeBaseLoading(false);
    }
  }

  useEffect(() => {
    refreshKnowledgeBase();
  }, []);

  // Load saved conversations
  async function refreshChats() {
    try {
      setHistoryError("");
      const response = await fetch(`${API}/chats`);

      if (!response.ok) {
        throw new Error("Unable to load chat history.");
      }

      const data = await response.json();
      setChats(data.chats || []);
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Chat history loading failed."
      );
    }
  }

  useEffect(() => {
    refreshChats();
  }, []);

  // Create new saved conversation
  async function newChat() {
    if (loading || uploading) return;

    try {
      setHistoryError("");
      const response = await fetch(`${API}/chats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "New Chat",
          model: selectedModel || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to create a new chat.");
      }

      const data = await response.json();
      const chat = data.chat || data;

      setActiveChatId(chat.id);
      setMessages([]);
      setInput("");
      setDocument(null);
      setArchivedDocumentName("");
      setUploadError("");
      await refreshChats();
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Unable to create chat."
      );
    }
  }

  // Open an existing saved conversation
  async function openChat(chatId: string) {
    if (loading || historyLoading) return;

    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(`${API}/chats/${chatId}`);

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to open conversation.");
      }

      const data = await response.json();
      const chat = data.chat || data;

      const savedMessages: Message[] = (chat.messages || []).map(
        (message: any) => ({
          role: message.role,
          content: message.content,
          sources: message.sources || [],
          document_filename: message.document_filename || null,
        })
      );

      setActiveChatId(chat.id);
      setMessages(savedMessages);
      setInput("");
      setDocument(null);

      setArchivedDocumentName(chat.document_filename || "");

      if (chat.model && models.some((model) => model.name === chat.model)) {
        setSelectedModel(chat.model);
      }
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Unable to open chat."
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  // Rename a saved conversation
  async function renameChat(chatId: string, currentTitle: string) {
    const newTitle = window.prompt("Enter a new chat name:", currentTitle);
    if (newTitle === null) return;

    const cleanTitle = newTitle.trim();
    if (!cleanTitle || cleanTitle === currentTitle) return;

    try {
      const response = await fetch(`${API}/chats/${chatId}/title`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleanTitle }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to rename chat.");
      }

      await refreshChats();
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Chat rename failed."
      );
    }
  }

  // Delete a saved conversation
  async function deleteChat(chatId: string) {
    const confirmed = window.confirm(
      "Delete this conversation and its saved messages?"
    );
    if (!confirmed) return;

    try {
      const response = await fetch(`${API}/chats/${chatId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Unable to delete chat.");
      }

      if (activeChatId === chatId) {
        setActiveChatId(null);
        setMessages([]);
        setDocument(null);
        setArchivedDocumentName("");
        setInput("");
      }

      await refreshChats();
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Chat deletion failed."
      );
    }
  }

  // Upload temporary PDF
  async function uploadPDF(file: File) {
    setUploadError("");

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Please select a PDF file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError("PDF must be smaller than 10 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);

    try {
      const response = await fetch(`${API}/rag/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "PDF upload failed.");
      }

      setDocument({
        document_id: data.document_id,
        filename: data.filename,
        characters: data.characters,
      });

      setArchivedDocumentName("");
      setMessages([]);
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : "PDF upload failed."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  // Remove uploaded temporary PDF
  async function removePDF() {
    if (!document) return;

    try {
      await fetch(`${API}/rag/document/${document.document_id}`, {
        method: "DELETE",
      });
    } catch (error) {
      console.error("Document removal error:", error);
    }

    setDocument(null);
    setArchivedDocumentName("");
    setMessages([]);
    setUploadError("");
  }

  // Send chat message
  async function sendMessage() {
    const text = input.trim();

    if (!text || loading || !selectedModel) return;

    const userMessage: Message = {
      role: "user",
      content: text,
    };

    const updatedMessages = [...messages, userMessage];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch(`${API}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: activeChatId,
          messages: updatedMessages.map(({ role, content }) => ({
            role,
            content,
          })),
          model: selectedModel,
          document_id: document?.document_id || null,
          knowledge_base_enabled: knowledgeBaseEnabled,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `API error: ${response.status}`);
      }

      const data = await response.json();

      const returnedChatId = data.chat_id;
      if (returnedChatId) {
        setActiveChatId(returnedChatId);
      }

      const assistantMessage: Message = {
        role: "assistant",
        content: data.response,
        sources: data.sources || [],
        document_filename: data.document_filename || null,
      };

      setMessages((prev) => [...prev, assistantMessage]);
      await refreshChats();
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? `Error: ${error.message}`
              : "Unable to connect to AI Nexus backend.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ai-chat">
      {/* Chat History Sidebar */}
      <aside className="ai-chat-sidebar">
        <div className="ai-chat-sidebar-header">
          <div className="ai-chat-history-title">
            <History size={18} />
            <span>Chat History</span>
          </div>

          <button
            className="ai-chat-sidebar-new"
            onClick={newChat}
            disabled={loading || uploading}
            title="Create a new conversation"
          >
            <Plus size={16} />
            <span>New Chat</span>
          </button>
        </div>

        <div className="ai-chat-history-list">
          {chats.length === 0 && (
            <div className="ai-chat-history-empty">
              <MessageSquare size={22} />
              <p>No conversations yet</p>
              <span>Your chats will appear here.</span>
            </div>
          )}

          {chats.map((chat) => (
            <div
              key={chat.id}
              className={`ai-chat-history-item ${
                activeChatId === chat.id ? "active" : ""
              }`}
            >
              <button
                className="ai-chat-history-open"
                onClick={() => openChat(chat.id)}
                disabled={loading || historyLoading}
                title={chat.title}
              >
                <MessageSquare size={15} />
                <div className="ai-chat-history-item-text">
                  <strong>{chat.title || "Untitled Chat"}</strong>
                  <span>
                    {chat.last_message
                      ? chat.last_message.slice(0, 45)
                      : "No messages yet"}
                  </span>
                </div>
              </button>

              <div className="ai-chat-history-actions">
                <button
                  onClick={() => renameChat(chat.id, chat.title || "New Chat")}
                  title="Rename conversation"
                  disabled={loading || historyLoading}
                >
                  <Pencil size={13} />
                </button>

                <button
                  onClick={() => deleteChat(chat.id)}
                  title="Delete conversation"
                  disabled={loading || historyLoading}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="ai-chat-main">
        <header className="ai-chat-header">
          <div className="ai-chat-title">
            <Bot size={22} />
            <div>
              <h2>AI Chat Studio</h2>
              <span>
                Local AI · {selectedModel || "Loading model..."}
              </span>
            </div>
          </div>

          {/* FIXED MODEL DROPDOWN */}
          <div className="ai-chat-controls">
            <span className="fixed-model-label">Qwen · Local AI</span>
          </div>
        </header>

        {modelError && (
          <div className="ai-chat-error">
            <RefreshCw size={15} />
            {modelError}
          </div>
        )}

        {historyError && (
          <div className="ai-chat-error">
            <RefreshCw size={15} />
            {historyError}
          </div>
        )}

        {uploadError && (
          <div className="ai-chat-error">
            <RefreshCw size={15} />
            {uploadError}
          </div>
        )}

        {/* Permanent Knowledge Base Control */}
        <div className="ai-chat-kb-bar">
          <button
            type="button"
            className={`ai-chat-kb-toggle ${
              knowledgeBaseEnabled ? "enabled" : ""
            }`}
            onClick={() => setKnowledgeBaseEnabled((prev) => !prev)}
            disabled={loading || uploading || knowledgeBaseLoading}
            aria-pressed={knowledgeBaseEnabled}
            title="Toggle permanent document retrieval"
          >
            <BookOpen size={17} />
            <span>Knowledge Base</span>
            <span className="ai-chat-kb-toggle-state">
              {knowledgeBaseEnabled ? "ON" : "OFF"}
            </span>
          </button>

          <div className="ai-chat-kb-status">
            {knowledgeBaseLoading ? (
              <>
                <Loader2 size={14} className="ai-chat-spinner" />
                Loading library...
              </>
            ) : knowledgeBaseError ? (
              <>
                <RefreshCw size={14} />
                Library unavailable
              </>
            ) : (
              <>
                <BookOpen size={14} />
                {knowledgeBaseCount} saved PDF
                {knowledgeBaseCount !== 1 ? "s" : ""}
              </>
            )}
          </div>

          {knowledgeBaseEnabled && (
            <span className="ai-chat-kb-hint">
              Saved documents will be searched for relevant context.
            </span>
          )}
        </div>

        {/* Hidden PDF picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadPDF(file);
          }}
        />

        {/* Active temporary PDF indicator */}
        {document && (
          <div className="ai-chat-document-bar">
            <FileText size={18} />
            <div className="ai-chat-document-info">
              <strong>{document.filename}</strong>
              <span>
                PDF ready · {document.characters.toLocaleString()} characters
              </span>
            </div>
            <button
              onClick={removePDF}
              className="ai-chat-document-remove"
              title="Remove PDF"
              disabled={loading}
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* Historical PDF notice */}
        {!document && archivedDocumentName && (
          <div className="ai-chat-document-bar ai-chat-document-archived">
            <FileText size={18} />
            <div className="ai-chat-document-info">
              <strong>{archivedDocumentName}</strong>
              <span>Previously attached · Upload again to ask new PDF questions</span>
            </div>
            <button
              className="ai-chat-document-remove"
              onClick={() => setArchivedDocumentName("")}
              title="Dismiss notice"
            >
              <X size={17} />
            </button>
          </div>
        )}

        <div className="ai-chat-messages">
          {historyLoading && (
            <div className="ai-chat-history-loading">
              <Loader2 size={18} className="ai-chat-spinner" />
              Loading conversation...
            </div>
          )}

          {messages.length === 0 && !historyLoading && (
            <div className="ai-chat-welcome">
              <Bot size={42} />
              <h3>Welcome to AI Nexus</h3>
              <p>
                {document
                  ? `Ask questions about ${document.filename}`
                  : knowledgeBaseEnabled
                    ? "Ask questions about your permanent document library."
                    : "Ask your local AI model anything to get started."}
              </p>
              <p className="ai-chat-model-hint">
                Selected model: {selectedModel || "Loading..."}
              </p>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={index}
              className={`ai-chat-message ${message.role}`}
            >
              <div className="ai-chat-avatar">
                {message.role === "assistant" ? (
                  <Bot size={18} />
                ) : (
                  <User size={18} />
                )}
              </div>

              <div className="ai-chat-content">
                <div className="ai-chat-bubble">{message.content}</div>

                {/* RAG Sources / Evidence */}
                {message.role === "assistant" &&
                  message.sources &&
                  message.sources.length > 0 && (
                    <div className="ai-chat-sources">
                      <div className="ai-chat-sources-heading">
                        <BookOpen size={16} />
                        <span>Sources / Evidence</span>
                        <span className="ai-chat-sources-count">
                          {message.sources.length}
                        </span>
                      </div>

                      {message.sources.map((source, sourceIndex) => (
                        <details
                          key={`${index}-${source.rank}-${sourceIndex}`}
                          className="ai-chat-source"
                        >
                          <summary className="ai-chat-source-summary">
                            <div className="ai-chat-source-label">
                              <span className="ai-chat-source-rank">
                                {source.rank}
                              </span>

                              <div className="ai-chat-source-title">
                                <strong>
                                  {source.source_type === "knowledge_base"
                                    ? "Permanent Knowledge Base"
                                    : source.rank === 1
                                      ? "Most relevant source"
                                      : `Source ${source.rank}`}
                                </strong>
                                <span>{source.filename}</span>
                              </div>
                            </div>

                            <div className="ai-chat-source-score">
                              {(source.score * 100).toFixed(2)}%
                              <ChevronDown size={15} />
                            </div>
                          </summary>

                          <div className="ai-chat-source-text">
                            {source.text}
                          </div>
                        </details>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="ai-chat-message assistant">
              <div className="ai-chat-avatar">
                <Bot size={18} />
              </div>

              <div className="ai-chat-bubble ai-chat-loading">
                <Loader2 size={16} className="ai-chat-spinner" />
                {document || knowledgeBaseEnabled
                  ? "Searching documents and thinking..."
                  : "Thinking..."}
              </div>
            </div>
          )}
        </div>

        <div className="ai-chat-input-area">
          <button
            className="ai-chat-upload-button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || uploading}
            title="Upload a temporary PDF document"
            type="button"
          >
            {uploading ? (
              <Loader2 size={18} className="ai-chat-spinner" />
            ) : (
              <Paperclip size={18} />
            )}
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              uploading
                ? "Uploading PDF..."
                : document
                  ? `Ask about ${document.filename}...`
                  : knowledgeBaseEnabled
                    ? "Ask about your saved documents..."
                    : selectedModel
                      ? `Message ${selectedModel}...`
                      : "Loading local model..."
            }
            rows={1}
            disabled={loading || uploading || !selectedModel}
          />

          <button
            onClick={sendMessage}
            disabled={!input.trim() || loading || !selectedModel || uploading}
            title="Send message"
          >
            {loading ? (
              <Loader2 size={18} className="ai-chat-spinner" />
            ) : (
              <Send size={18} />
            )}
          </button>
        </div>

        <footer className="ai-chat-footer">
          <Sparkles size={12} />
          AI Nexus · Your messages are processed locally by Ollama
        </footer>
      </section>
    </div>
  );
}
