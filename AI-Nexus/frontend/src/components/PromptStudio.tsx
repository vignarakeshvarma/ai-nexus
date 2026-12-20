
import { useEffect, useState } from "react";
import "./PromptStudio.css";

interface Prompt {
  id: string;
  title: string;
  content: string;
  category: string;
  description: string;
  created_at: string;
  updated_at: string;
}

interface TestResult {
  prompt_title: string;
  filled_prompt: string;
  response: string;
  model: string;
}

const API_URL = "http://127.0.0.1:8000";

const EMPTY_PROMPT = {
  title: "",
  content: "",
  category: "General",
  description: "",
};

export default function PromptStudio() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [form, setForm] = useState(EMPTY_PROMPT);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Prompt testing states
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testError, setTestError] = useState("");

  // Dynamic Ollama model states
  const [selectedModel, setSelectedModel] = useState("qwen2.5:1.5b");
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState("");

  // Load installed Ollama models
  const loadModels = async () => {
    setModelsLoading(true);
    setModelsError("");

    try {
      const response = await fetch(`${API_URL}/api/models`);

      if (!response.ok) {
        throw new Error("Failed to fetch models");
      }

      const data = await response.json();

      const modelNames = (data.models || []).map((model: any) =>
        typeof model === "string" ? model : model.name
      ).filter((name: string) => name === "qwen2.5:1.5b");

      setAvailableModels(modelNames);

      if (modelNames.length > 0 && !modelNames.includes(selectedModel)) {
        setSelectedModel(modelNames[0]);
      }
    } catch (error) {
      setModelsError("Unable to load local Ollama models.");
    } finally {
      setModelsLoading(false);
    }
  };

  // Detect variables such as {{code}}, {{topic}}, {{question}}
  const detectedVariables = Array.from(
    new Set(
      Array.from(
        form.content.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g),
        (match) => match[1]
      )
    )
  );

  // Load prompts
  const loadPrompts = async () => {
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/prompts`);

      if (!response.ok) {
        throw new Error("Failed to load prompts");
      }

      const data = await response.json();
      setPrompts(data.prompts || []);
    } catch (error) {
      setMessage("Unable to connect to Prompt Studio backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrompts();
    loadModels();
  }, []);

  // Reset test state
  const resetTest = () => {
    setVariables({});
    setTestResult(null);
    setTestError("");
    setTesting(false);
  };

  // Clear result only
  const clearTestResult = () => {
    setTestResult(null);
    setTestError("");
    setMessage("");
  };

  // Create new prompt
  const createNew = () => {
    setSelectedPrompt(null);
    setForm(EMPTY_PROMPT);
    setMessage("");
    resetTest();
  };

  // Select prompt
  const selectPrompt = (prompt: Prompt) => {
    setSelectedPrompt(prompt);
    setForm({
      title: prompt.title,
      content: prompt.content,
      category: prompt.category,
      description: prompt.description,
    });
    setMessage("");
    resetTest();
  };

  // Save prompt
  const savePrompt = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      setMessage("Title and prompt content are required.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const url = selectedPrompt
        ? `${API_URL}/api/prompts/${selectedPrompt.id}`
        : `${API_URL}/api/prompts`;

      const response = await fetch(url, {
        method: selectedPrompt ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        throw new Error("Save failed");
      }

      const data = await response.json();
      setMessage(data.message || "Prompt saved successfully.");

      await loadPrompts();

      if (data.prompt) {
        setSelectedPrompt(data.prompt);
        setForm({
          title: data.prompt.title,
          content: data.prompt.content,
          category: data.prompt.category,
          description: data.prompt.description,
        });
        resetTest();
      }
    } catch (error) {
      setMessage("Failed to save prompt.");
    } finally {
      setSaving(false);
    }
  };

  // Delete prompt
  const deletePrompt = async () => {
    if (!selectedPrompt) return;

    const confirmed = window.confirm(
      `Delete "${selectedPrompt.title}"?`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `${API_URL}/api/prompts/${selectedPrompt.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        throw new Error("Delete failed");
      }

      setMessage("Prompt deleted successfully.");
      createNew();
      await loadPrompts();
    } catch (error) {
      setMessage("Failed to delete prompt.");
    }
  };

  // Update variable values
  const updateVariable = (name: string, value: string) => {
    setVariables((previous) => ({
      ...previous,
      [name]: value,
    }));

    setTestResult(null);
    setTestError("");
  };

  // Test prompt with local Ollama
  const testPrompt = async () => {
    if (!selectedPrompt) {
      setMessage("Save your prompt before testing it.");
      return;
    }

    if (detectedVariables.some((name) => !variables[name]?.trim())) {
      setTestError("Please fill in all required variable fields.");
      return;
    }

    setTesting(true);
    setTestError("");
    setTestResult(null);
    setMessage("");

    try {
      const response = await fetch(`${API_URL}/api/prompts/test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt_id: selectedPrompt.id,
          variables,
          model: selectedModel,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Prompt testing failed.");
      }

      setTestResult(data);
    } catch (error) {
      setTestError(
        error instanceof Error ? error.message : "Failed to test prompt."
      );
    } finally {
      setTesting(false);
    }
  };

  // Copy AI response to clipboard
  const copyTestResponse = async () => {
    if (!testResult?.response) return;

    try {
      await navigator.clipboard.writeText(testResult.response);
      setMessage("AI response copied to clipboard!");
    } catch (error) {
      console.error("Failed to copy response:", error);
      setMessage("Failed to copy response.");
    }
  };

  // Copy the filled prompt
  const copyFilledPrompt = async () => {
    if (!testResult?.filled_prompt) return;

    try {
      await navigator.clipboard.writeText(testResult.filled_prompt);
      setMessage("Filled prompt copied to clipboard!");
    } catch (error) {
      console.error("Failed to copy filled prompt:", error);
      setMessage("Failed to copy filled prompt.");
    }
  };

  // Search prompts
  const filteredPrompts = prompts.filter((prompt) => {
    const term = search.toLowerCase();

    return (
      prompt.title.toLowerCase().includes(term) ||
      prompt.category.toLowerCase().includes(term) ||
      prompt.description.toLowerCase().includes(term)
    );
  });

  return (
    <div className="prompt-studio">
      {/* Header */}
      <div className="prompt-studio-header">
        <div>
          <h1>Prompt Studio</h1>
          <p>Build, organize, and test your AI prompts.</p>
        </div>

        <button className="prompt-new-btn" onClick={createNew}>
          + New Prompt
        </button>
      </div>

      {/* Search */}
      <div className="prompt-search">
        <input
          type="text"
          placeholder="Search prompts..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="prompt-studio-layout">
        {/* Prompt Library */}
        <aside className="prompt-library">
          <div className="prompt-library-header">
            <h3>My Prompts</h3>
            <span>{prompts.length}</span>
          </div>

          {loading ? (
            <p className="prompt-empty">Loading prompts...</p>
          ) : filteredPrompts.length === 0 ? (
            <p className="prompt-empty">No prompts found.</p>
          ) : (
            filteredPrompts.map((prompt) => (
              <button
                key={prompt.id}
                className={`prompt-library-item ${
                  selectedPrompt?.id === prompt.id ? "active" : ""
                }`}
                onClick={() => selectPrompt(prompt)}
              >
                <strong>{prompt.title}</strong>
                <span>{prompt.category}</span>
                <small>{prompt.description}</small>
              </button>
            ))
          )}
        </aside>

        {/* Prompt Editor */}
        <section className="prompt-editor">
          <div className="prompt-editor-header">
            <h2>{selectedPrompt ? "Edit Prompt" : "Create Prompt"}</h2>

            {selectedPrompt && (
              <button className="prompt-delete-btn" onClick={deletePrompt}>
                Delete
              </button>
            )}
          </div>

          <label>Prompt Title</label>
          <input
            type="text"
            placeholder="Enter prompt title"
            value={form.title}
            onChange={(e) =>
              setForm({ ...form, title: e.target.value })
            }
          />

          <label>Category</label>
          <input
            type="text"
            placeholder="e.g. Programming, Writing, AI"
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value })
            }
          />

          <label>Description</label>
          <input
            type="text"
            placeholder="Short description"
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
          />

          <label>Prompt Content</label>
          <textarea
            rows={12}
            placeholder="Write your prompt here... Use {{variable}} for dynamic values."
            value={form.content}
            onChange={(e) =>
              setForm({ ...form, content: e.target.value })
            }
          />

          <div className="prompt-variable-hint">
            💡 Use variables like <code>{"{{code}}"}</code> or{" "}
            <code>{"{{topic}}"}</code> inside your prompt.
          </div>

          <div className="prompt-editor-actions">
            <button
              className="prompt-save-btn"
              onClick={savePrompt}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save Prompt"}
            </button>

            <button className="prompt-reset-btn" onClick={createNew}>
              Clear
            </button>
          </div>

          {message && <div className="prompt-message">{message}</div>}

          {/* Prompt Testing Playground */}
          <div className="prompt-testing-panel">
            <div className="prompt-testing-header">
              <h2>🧪 Prompt Testing Playground</h2>
              <p>Test your saved prompt using your local AI model.</p>
            </div>

            {/* Detected Variables */}
            <div className="prompt-detected-variables">
              <h3>Detected Variables</h3>

              {detectedVariables.length === 0 ? (
                <p>No variables detected. Your prompt can be tested directly.</p>
              ) : (
                <div className="prompt-test-variable-list">
                  {detectedVariables.map((variable) => (
                    <span className="prompt-variable-tag" key={variable}>
                      {"{{" + variable + "}}"}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Dynamic Variable Inputs */}
            {detectedVariables.length > 0 && (
              <div className="prompt-test-inputs">
                {detectedVariables.map((variable) => (
                  <div className="prompt-test-field" key={variable}>
                    <label>{variable}</label>
                    <textarea
                      rows={variable === "code" ? 5 : 3}
                      placeholder={`Enter ${variable}...`}
                      value={variables[variable] || ""}
                      onChange={(e) =>
                        updateVariable(variable, e.target.value)
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="prompt-test-model">
              <label>Fixed local model</label>
              <p className="prompt-test-notice">Qwen 2.5 1.5B · {modelsLoading ? "Checking model..." : modelsError ? modelsError : availableModels.length ? "Ready" : "Not installed in Ollama"}</p>
            </div>

            {/* Test Button */}
            <button
              className="prompt-test-btn"
              onClick={testPrompt}
              disabled={testing || !selectedPrompt}
            >
              {testing ? "⏳ Testing with Ollama..." : "▶ Test Prompt"}
            </button>

            {!selectedPrompt && (
              <p className="prompt-test-notice">
                Save the prompt first to enable testing.
              </p>
            )}

            {/* Error */}
            {testError && (
              <div className="prompt-test-error">{testError}</div>
            )}

            {/* Result */}
            {testResult && (
              <div className="prompt-test-result">
                <div className="prompt-test-result-header">
                  <h3>AI Response</h3>

                  <div className="prompt-result-actions">
                    <button
                      type="button"
                      className="prompt-copy-btn"
                      onClick={copyTestResponse}
                    >
                      📋 Copy Response
                    </button>

                    <span>{testResult.model}</span>
                  </div>
                </div>

                <div className="prompt-test-response">
                  {testResult.response}
                </div>

                {/* Result Actions */}
                <div className="prompt-result-actions">
                  <button
                    type="button"
                    className="prompt-copy-btn"
                    onClick={copyFilledPrompt}
                  >
                    📄 Copy Filled Prompt
                  </button>

                  <button
                    type="button"
                    className="prompt-copy-btn"
                    onClick={clearTestResult}
                  >
                    ✕ Clear Result
                  </button>
                </div>

                <details className="prompt-test-preview">
                  <summary>View Filled Prompt</summary>
                  <pre>{testResult.filled_prompt}</pre>
                </details>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
