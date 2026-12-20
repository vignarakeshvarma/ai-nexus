
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Database,
  FileText,
  Search,
  Upload,
  Trash2,
  RefreshCw,
  Layers,
  Clock,
  Loader2,
} from "lucide-react";
import "./KnowledgeBase.css";

const API = "http://127.0.0.1:8000";

type Document = {
  id: string;
  filename: string;
  characters: number;
  chunk_count: number;
  created_at: string;
};

type SearchResult = {
  document_id: string;
  filename: string;
  rank: number;
  chunk_index: number;
  score: number;
  text: string;
};

type Props = {
  onBack: () => void;
};

function KnowledgeBase({ onBack }: Props) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadDocuments() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/api/knowledge/documents`);

      if (!response.ok) {
        throw new Error("Failed to load documents.");
      }

      const data = await response.json();
      setDocuments(data.documents || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load documents."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  async function handleUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are supported.");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("PDF size must be 10 MB or less.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API}/api/knowledge/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Upload failed.");
      }

      setMessage(`${file.name} uploaded successfully.`);
      await loadDocuments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Upload failed."
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleDelete(documentId: string, filename: string) {
    const confirmed = window.confirm(
      `Delete "${filename}" permanently?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API}/api/knowledge/documents/${documentId}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Delete failed.");
      }

      setMessage(`${filename} deleted successfully.`);
      setSearchResults((previous) =>
        previous.filter((result) => result.document_id !== documentId)
      );

      await loadDocuments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Delete failed."
      );
    }
  }

  async function handleSearch(event: React.FormEvent) {
    event.preventDefault();

    const query = searchQuery.trim();
    if (!query) return;

    setSearching(true);
    setError("");
    setSearchResults([]);

    try {
      const response = await fetch(`${API}/api/knowledge/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          top_k: 5,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Search failed.");
      }

      setSearchResults(data.results || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Search failed."
      );
    } finally {
      setSearching(false);
    }
  }

  function formatDate(value: string) {
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  }

  function formatCharacters(value: number) {
    return new Intl.NumberFormat().format(value || 0);
  }

  return (
    <div className="kb-page">
      <header className="kb-header">
        <div>
          <span className="kb-breadcrumb">
            WORKSPACE / KNOWLEDGE BASE
          </span>
          <h1>Knowledge Base Manager</h1>
          <p>
            Manage your permanent documents and search their content.
          </p>
        </div>

        <button className="kb-back-button" onClick={onBack}>
          <ArrowLeft size={16} />
          Back to Overview
        </button>
      </header>

      <div className="kb-stats">
        <div className="kb-stat-card">
          <div className="kb-stat-icon">
            <Database size={20} />
          </div>
          <span>Total Documents</span>
          <strong>{loading ? "..." : documents.length}</strong>
        </div>

        <div className="kb-stat-card">
          <div className="kb-stat-icon">
            <Layers size={20} />
          </div>
          <span>Total Chunks</span>
          <strong>
            {loading
              ? "..."
              : documents.reduce(
                  (total, doc) => total + (doc.chunk_count || 0),
                  0
                )}
          </strong>
        </div>

        <div className="kb-stat-card">
          <div className="kb-stat-icon">
            <FileText size={20} />
          </div>
          <span>Total Characters</span>
          <strong>
            {loading
              ? "..."
              : formatCharacters(
                  documents.reduce(
                    (total, doc) => total + (doc.characters || 0),
                    0
                  )
                )}
          </strong>
        </div>
      </div>

      <section className="kb-panel">
        <div className="kb-panel-heading">
          <div>
            <h2>
              <Upload size={19} />
              Upload Documents
            </h2>
            <p>Save PDF files permanently to your local AI library.</p>
          </div>
        </div>

        <label className={`kb-upload-zone ${uploading ? "disabled" : ""}`}>
          {uploading ? (
            <Loader2 size={26} className="kb-spin" />
          ) : (
            <Upload size={26} />
          )}

          <strong>
            {uploading
              ? "Processing PDF and generating embeddings..."
              : "Click to upload a PDF"}
          </strong>

          <span>PDF only · Maximum file size 10 MB</span>

          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleUpload}
            disabled={uploading}
          />
        </label>
      </section>

      <section className="kb-panel">
        <div className="kb-panel-heading">
          <div>
            <h2>
              <Search size={19} />
              Semantic Document Search
            </h2>
            <p>Find relevant passages across all saved PDFs.</p>
          </div>
        </div>

        <form className="kb-search-form" onSubmit={handleSearch}>
          <input
            type="text"
            placeholder="Search your documents..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />

          <button type="submit" disabled={searching || !searchQuery.trim()}>
            {searching ? (
              <Loader2 size={17} className="kb-spin" />
            ) : (
              <Search size={17} />
            )}
            Search
          </button>
        </form>

        {searchResults.length > 0 && (
          <div className="kb-search-results">
            <h3>{searchResults.length} matching chunks</h3>

            {searchResults.map((result, index) => (
              <article
                className="kb-result-card"
                key={`${result.document_id}-${result.chunk_index}-${index}`}
              >
                <div className="kb-result-top">
                  <strong>{result.filename}</strong>
                  <span>
                    {(result.score * 100).toFixed(1)}% match
                  </span>
                </div>

                <p>{result.text}</p>

                <small>Chunk {result.chunk_index + 1}</small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="kb-panel">
        <div className="kb-panel-heading">
          <div>
            <h2>
              <FileText size={19} />
              Saved Documents
            </h2>
            <p>Your permanent locally stored PDF library.</p>
          </div>

          <button
            className="kb-refresh-button"
            onClick={loadDocuments}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "kb-spin" : ""} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="kb-loading">
            <Loader2 size={22} className="kb-spin" />
            Loading documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="kb-empty">
            <Database size={35} />
            <h3>Your Knowledge Base is empty</h3>
            <p>Upload a PDF above to start building your library.</p>
          </div>
        ) : (
          <div className="kb-document-list">
            {documents.map((doc) => (
              <article className="kb-document-card" key={doc.id}>
                <div className="kb-document-icon">
                  <FileText size={22} />
                </div>

                <div className="kb-document-info">
                  <strong title={doc.filename}>{doc.filename}</strong>

                  <div className="kb-document-meta">
                    <span>
                      <Layers size={13} />
                      {doc.chunk_count} chunks
                    </span>
                    <span>
                      <FileText size={13} />
                      {formatCharacters(doc.characters)} characters
                    </span>
                    <span>
                      <Clock size={13} />
                      {formatDate(doc.created_at)}
                    </span>
                  </div>
                </div>

                <button
                  className="kb-delete-button"
                  title={`Delete ${doc.filename}`}
                  onClick={() => handleDelete(doc.id, doc.filename)}
                >
                  <Trash2 size={17} />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {message && (
        <div className="kb-message success">{message}</div>
      )}

      {error && (
        <div className="kb-message error">{error}</div>
      )}
    </div>
  );
}

export default KnowledgeBase;
