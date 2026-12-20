
import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Loader2,
  Play,
  Trophy,
  Zap,
  RefreshCw,
  Trash2,
  History,
  BarChart3,
  Target,
  Gauge,
  Medal,
  FileDown,
  Star,
  Award,
} from "lucide-react";
import "./ModelArena.css";

type OllamaModel = { name: string };

type ModelResult = {
  model: string;
  response: string;
  time_seconds: number;
  error: string | null;
};

type CompareResponse = {
  history_id: number;
  prompt: string;
  results: ModelResult[];
  faster_model: string;
};

type HistoryItem = {
  id: number;
  prompt: string;
  model_a: string;
  model_b: string;
  response_a: string;
  response_b: string;
  time_a: number;
  time_b: number;
  faster_model: string;
  created_at: string;
  quality_a: number | null;
  quality_b: number | null;
  quality_winner: string | null;
};

type ModelAnalytics = {
  model: string;
  total_runs: number;
  wins: number;
  average_time_seconds: number;
  total_time_seconds: number;
  rated_runs: number;
  average_quality: number | null;
  quality_wins: number;
};

type AnalyticsResponse = {
  total_comparisons: number;
  models_count: number;
  fastest_model: ModelAnalytics | null;
  quality_leader: ModelAnalytics | null;
  model_stats: ModelAnalytics[];
};

type RatingDraft = {
  quality_a: number;
  quality_b: number;
};

// ==========================================
// STEP 20.20 - QUICK BENCHMARK PRESETS
// ==========================================

const benchmarkPresets = [
  {
    name: "General Knowledge",
    prompt:
      "Explain how artificial intelligence works in simple terms. Give three real-world applications and explain their benefits.",
  },
  {
    name: "Coding Challenge",
    prompt:
      "Write a Python function to find the second largest unique number in a list. Explain the logic and provide three test cases.",
  },
  {
    name: "Logical Reasoning",
    prompt:
      "A farmer has 17 sheep. All but 9 run away. How many sheep remain? Explain your reasoning carefully.",
  },
  {
    name: "Creative Writing",
    prompt:
      "Write a short, creative story about an AI assistant that runs completely offline and discovers an unexpected capability.",
  },
  {
    name: "Data Analysis",
    prompt:
      "Analyze this data: [12, 15, 18, 18, 20, 22, 25, 30]. Calculate the mean, median, mode, range, and explain the results.",
  },
];

const API = "http://127.0.0.1:8000";

export default function ModelArena() {
  const [models, setModels] = useState<OllamaModel[]>([]);
  const [modelA, setModelA] = useState("");
  const [modelB, setModelB] = useState("");
  const [prompt, setPrompt] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");
  const [results, setResults] = useState<ModelResult[]>([]);
  const [fasterModel, setFasterModel] = useState("");
  const [comparisonId, setComparisonId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [error, setError] = useState("");

  // Benchmark history state
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [clearingHistory, setClearingHistory] = useState(false);

  // Quality rating state
  const [ratingDrafts, setRatingDrafts] = useState<Record<number, RatingDraft>>({});
  const [ratingSavingId, setRatingSavingId] = useState<number | null>(null);
  const [ratingError, setRatingError] = useState<Record<number, string>>({});
  const [ratingSuccess, setRatingSuccess] = useState<Record<number, string>>({});

  // Analytics state
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");

  // ==========================================
  // LOAD LOCAL MODELS
  // ==========================================

  useEffect(() => {
    const fetchModels = async () => {
      try {
        const res = await fetch(`${API}/api/models`);
        if (!res.ok) throw new Error("Unable to fetch local models.");

        const data = await res.json();
        const chatModels: OllamaModel[] = (data.models || []).filter(
          (model: OllamaModel) => model.name === "qwen2.5:1.5b"
        );

        setModels(chatModels);

        if (chatModels.length > 0) {
          setModelA(chatModels[0].name);
          setModelB(chatModels[0].name);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load models.");
      } finally {
        setModelsLoading(false);
      }
    };

    fetchModels();
  }, []);

  // ==========================================
  // LOAD HISTORY
  // ==========================================

  const fetchHistory = async () => {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const res = await fetch(`${API}/api/arena/history`);
      if (!res.ok) throw new Error("Unable to load benchmark history.");

      const data = await res.json();
      const fetchedHistory: HistoryItem[] = data.history || [];

      setHistory(fetchedHistory);

      // Initialize rating inputs from saved ratings.
      setRatingDrafts((previous) => {
        const updated = { ...previous };

        fetchedHistory.forEach((item) => {
          if (!updated[item.id]) {
            updated[item.id] = {
              quality_a: item.quality_a ?? 5,
              quality_b: item.quality_b ?? 5,
            };
          }
        });

        return updated;
      });
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : "Failed to load history."
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  // ==========================================
  // LOAD ANALYTICS
  // ==========================================

  const fetchAnalytics = async () => {
    setAnalyticsLoading(true);
    setAnalyticsError("");

    try {
      const res = await fetch(`${API}/api/arena/analytics`);
      if (!res.ok) throw new Error("Unable to load benchmark analytics.");

      const data: AnalyticsResponse = await res.json();
      setAnalytics(data);
    } catch (err) {
      setAnalyticsError(
        err instanceof Error ? err.message : "Failed to load analytics."
      );
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
    fetchAnalytics();
  }, []);

  // ==========================================
  // COMPARE MODELS
  // ==========================================

  const handleCompare = async () => {
    if (!prompt.trim()) {
      setError("Please enter a prompt to compare.");
      return;
    }

    setLoading(true);
    setError("");
    setResults([]);
    setFasterModel("");
    setComparisonId(null);

    try {
      const res = await fetch(`${API}/api/arena/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          model_a: modelA,
          model_b: modelB,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Benchmark run failed.");

      const comparison: CompareResponse = data;

      setResults(comparison.results || []);
      setFasterModel(comparison.faster_model || "");
      setComparisonId(comparison.history_id ?? null);

      await Promise.all([fetchHistory(), fetchAnalytics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // STEP 20.21 - QUALITY RATINGS
  // ==========================================

  const updateRatingDraft = (
    id: number,
    field: "quality_a" | "quality_b",
    value: number
  ) => {
    setRatingDrafts((previous) => ({
      ...previous,
      [id]: {
        ...(previous[id] || { quality_a: 5, quality_b: 5 }),
        [field]: value,
      },
    }));

    setRatingError((previous) => ({ ...previous, [id]: "" }));
    setRatingSuccess((previous) => ({ ...previous, [id]: "" }));
  };

  const handleSaveRating = async (item: HistoryItem) => {
    const draft = ratingDrafts[item.id];

    if (!draft) return;

    setRatingSavingId(item.id);
    setRatingError((previous) => ({ ...previous, [item.id]: "" }));
    setRatingSuccess((previous) => ({ ...previous, [item.id]: "" }));

    try {
      const res = await fetch(
        `${API}/api/arena/history/${item.id}/quality`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quality_a: draft.quality_a,
            quality_b: draft.quality_b,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to save quality ratings.");

      setRatingSuccess((previous) => ({
        ...previous,
        [item.id]: "Quality ratings saved successfully!",
      }));

      await Promise.all([fetchHistory(), fetchAnalytics()]);
    } catch (err) {
      setRatingError((previous) => ({
        ...previous,
        [item.id]: err instanceof Error ? err.message : "Rating save failed.",
      }));
    } finally {
      setRatingSavingId(null);
    }
  };

  // ==========================================
  // DELETE HISTORY
  // ==========================================

  const handleDeleteHistory = async (id: number) => {
    if (!window.confirm(`Delete benchmark comparison #${id}?`)) return;

    setDeletingId(id);
    setHistoryError("");

    try {
      const res = await fetch(`${API}/api/arena/history/${id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to delete comparison.");

      await Promise.all([fetchHistory(), fetchAnalytics()]);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  };

  // ==========================================
  // CLEAR ALL HISTORY
  // ==========================================

  const handleClearHistory = async () => {
    if (history.length === 0) return;

    if (
      !window.confirm(
        "Are you sure you want to delete ALL benchmark history? This cannot be undone."
      )
    )
      return;

    setClearingHistory(true);
    setHistoryError("");

    try {
      const res = await fetch(`${API}/api/arena/history`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to clear history.");

      setRatingDrafts({});
      setRatingError({});
      setRatingSuccess({});

      await Promise.all([fetchHistory(), fetchAnalytics()]);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : "Clear history failed."
      );
    } finally {
      setClearingHistory(false);
    }
  };

  const refreshAll = async () => {
    await Promise.all([fetchHistory(), fetchAnalytics()]);
  };

  const resetArena = () => {
    setPrompt("");
    setSelectedPreset("");
    setResults([]);
    setFasterModel("");
    setComparisonId(null);
    setError("");
  };

  // ==========================================
  // STEP 20.19 - CSV EXPORT
  // ==========================================

  const csvEscape = (value: string | number | null | undefined) => {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  };

  const exportBenchmarkReport = () => {
    const rows: (string | number)[][] = [];

    rows.push(["AI Nexus - Model Arena Benchmark Report"]);
    rows.push(["Generated At", new Date().toLocaleString()]);
    rows.push([]);

    // Overall analytics
    rows.push(["OVERALL ANALYTICS"]);
    rows.push(["Total Comparisons", analytics?.total_comparisons ?? 0]);
    rows.push(["Models Tested", analytics?.models_count ?? 0]);
    rows.push(["Fastest Average Model", analytics?.fastest_model?.model ?? "N/A"]);
    rows.push([
      "Fastest Average Response Time (seconds)",
      analytics?.fastest_model
        ? analytics.fastest_model.average_time_seconds.toFixed(3)
        : "N/A",
    ]);
    rows.push(["Quality Leader", analytics?.quality_leader?.model ?? "N/A"]);
    rows.push([
      "Quality Leader Average Score",
      analytics?.quality_leader?.average_quality ?? "N/A",
    ]);
    rows.push([
      "Total Speed Wins",
      analytics?.model_stats.reduce((sum, model) => sum + model.wins, 0) ?? 0,
    ]);
    rows.push([]);
    
    // Model performance
    rows.push(["MODEL PERFORMANCE"]);
    rows.push([
      "Model",
      "Speed Wins",
      "Total Runs",
      "Win Rate (%)",
      "Average Time (s)",
      "Total Time (s)",
      "Rated Runs",
      "Average Quality",
      "Quality Wins",
    ]);

    (analytics?.model_stats ?? []).forEach((model) => {
      const winRate =
        model.total_runs > 0 ? (model.wins / model.total_runs) * 100 : 0;

      rows.push([
        model.model,
        model.wins,
        model.total_runs,
        winRate.toFixed(2),
        model.average_time_seconds.toFixed(3),
        model.total_time_seconds.toFixed(3),
        model.rated_runs ?? 0,
        model.average_quality ?? "N/A",
        model.quality_wins ?? 0,
      ]);
    });

    rows.push([]);
    rows.push(["BENCHMARK HISTORY"]);
    rows.push([
      "ID",
      "Prompt",
      "Model A",
      "Model A Response",
      "Model A Time (s)",
      "Model A Quality",
      "Model B",
      "Model B Response",
      "Model B Time (s)",
      "Model B Quality",
      "Faster Model",
      "Quality Winner",
      "Created At",
    ]);

    history.forEach((item) => {
      const qualityWinner =
        item.quality_winner === "model_a"
          ? item.model_a
          : item.quality_winner === "model_b"
            ? item.model_b
            : item.quality_winner === "tie"
              ? "Tie"
              : "Not rated";

      rows.push([
        item.id,
        item.prompt,
        item.model_a,
        item.response_a,
        Number(item.time_a).toFixed(3),
        item.quality_a ?? "Not rated",
        item.model_b,
        item.response_b,
        Number(item.time_b).toFixed(3),
        item.quality_b ?? "Not rated",
        item.faster_model,
        qualityWinner,
        item.created_at
          ? new Date(item.created_at + "Z").toLocaleString()
          : "Date unavailable",
      ]);
    });

    const csvContent = rows
      .map((row) => row.map(csvEscape).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = `AI_Nexus_Benchmark_Report_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  };

  // ==========================================
  // ANALYTICS CALCULATIONS
  // ==========================================

  const chartModels = analytics?.model_stats ?? [];

  const totalWins = chartModels.reduce((sum, model) => sum + model.wins, 0);
  const fastestAverage = analytics?.fastest_model?.average_time_seconds ?? 0;

  const maxWins = Math.max(1, ...chartModels.map((model) => model.wins));
  const maxResponseTime = Math.max(
    0.01,
    ...chartModels.map((model) => model.average_time_seconds)
  );
  const maxRuns = Math.max(1, ...chartModels.map((model) => model.total_runs));

  // Leaderboard: wins -> win rate -> speed
  const leaderboardModels = [...chartModels].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;

    const winRateA = a.total_runs > 0 ? a.wins / a.total_runs : 0;
    const winRateB = b.total_runs > 0 ? b.wins / b.total_runs : 0;

    if (winRateB !== winRateA) return winRateB - winRateA;

    return a.average_time_seconds - b.average_time_seconds;
  });

  // Smart insights
  const bestOverallModel = [...chartModels].sort((a, b) => b.wins - a.wins)[0];

  const mostTestedModel = [...chartModels].sort(
    (a, b) => b.total_runs - a.total_runs
  )[0];

  const winRateLeader = [...chartModels].sort((a, b) => {
    const rateA = a.total_runs > 0 ? a.wins / a.total_runs : 0;
    const rateB = b.total_runs > 0 ? b.wins / b.total_runs : 0;
    return rateB - rateA;
  })[0];

  const bestWinRate = winRateLeader
    ? winRateLeader.total_runs > 0
      ? (winRateLeader.wins / winRateLeader.total_runs) * 100
      : 0
    : 0;

  const qualityLeader = analytics?.quality_leader ?? null;

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="model-arena">
      {/* Header */}
      <div className="arena-header">
        <div className="arena-heading-icon">
          <ArrowLeftRight size={22} />
        </div>
        <div>
          <h1>Model Arena</h1>
          <p>Measure Qwen response time and consistency with repeatable benchmark runs.</p>
        </div>
      </div>

      {/* Single-model benchmark controls */}
      <div className="arena-controls">
        <div className="arena-model-selection">
          <div className="arena-model-field">
            <label>Active local model</label>
            <div className="fixed-model-label">Qwen 2.5 1.5B</div>
          </div>
          <div className="arena-model-field">
            <label>Test mode</label>
            <div className="fixed-model-label">Two sequential benchmark runs</div>
          </div>
        </div>
        {modelsLoading && <p className="arena-status">Checking Qwen in Ollama...</p>}
        {!modelsLoading && models.length === 0 && (
          <p className="arena-status">Qwen 2.5 1.5B is not installed. Run: ollama pull qwen2.5:1.5b</p>
        )}

        {/* STEP 20.20 - QUICK BENCHMARK PRESETS */}
        <div className="arena-preset-field">
          <label>
            <Zap size={16} />
            Quick Benchmark Presets
          </label>

          <select
            value={selectedPreset}
            onChange={(e) => {
              const presetName = e.target.value;
              setSelectedPreset(presetName);

              const preset = benchmarkPresets.find(
                (item) => item.name === presetName
              );

              if (preset) {
                setPrompt(preset.prompt);
                setError("");
              }
            }}
          >
            <option value="">Choose a benchmark test...</option>

            {benchmarkPresets.map((preset) => (
              <option key={preset.name} value={preset.name}>
                {preset.name}
              </option>
            ))}
          </select>
        </div>

        {/* Prompt */}
        <div className="arena-prompt-field">
          <label>Benchmark prompt</label>
          <textarea
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setSelectedPreset("");
            }}
            placeholder="Choose a preset or enter a prompt to benchmark Qwen..."
            rows={5}
          />
        </div>

        {/* Actions */}
        <div className="arena-actions">
          <button
            className="arena-compare-button"
            onClick={handleCompare}
            disabled={loading || models.length === 0 || !modelA}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="arena-spinner" />
                Benchmarking...
              </>
            ) : (
              <>
                <Play size={16} />
                Run Benchmark
              </>
            )}
          </button>

          <button className="arena-reset-button" onClick={resetArena}>
            Clear
          </button>
        </div>

        {error && <div className="arena-error">{error}</div>}
      </div>

      {/* Current Comparison Results */}
      {results.length > 0 && (
        <div className="arena-results">
          <div className="arena-results-heading">
            <h2>Benchmark Results</h2>

            {fasterModel && fasterModel !== "Tie" && (
              <div className="arena-winner">
                <Trophy size={16} /> Faster: {fasterModel}
              </div>
            )}

            {fasterModel === "Tie" && (
              <div className="arena-winner">
                <Trophy size={16} /> Speed tie
              </div>
            )}
          </div>

          {comparisonId && (
            <p className="arena-status">
              Comparison #{comparisonId} saved to history. Rate the response quality
              below in Benchmark History.
            </p>
          )}

          <div className="arena-result-grid">
            {results.map((result, index) => (
              <div
                className={`arena-result-card ${
                  result.model === fasterModel ? "arena-fastest" : ""
                }`}
                key={`${result.model}-${index}`}
              >
                <div className="arena-result-title">
                  <h3>{result.model}</h3>
                  {result.model === fasterModel && fasterModel !== "Tie" && (
                    <span className="arena-fastest-tag">Fastest</span>
                  )}
                </div>

                <div className="arena-metrics">
                  <div className="arena-metric">
                    <Clock size={16} />
                    <span>{Number(result.time_seconds).toFixed(2)}s</span>
                  </div>
                  <div className="arena-metric">
                    <Zap size={16} />
                    <span>Response time</span>
                  </div>
                </div>

                {result.error ? (
                  <div className="arena-error">{result.error}</div>
                ) : (
                  <div className="arena-response">
                    {result.response || "No response returned."}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* BENCHMARK ANALYTICS */}
      {/* ========================================== */}

      <div className="arena-results arena-analytics-section">
        <div className="arena-results-heading">
          <h2>
            <BarChart3 size={20} /> Benchmark Analytics
          </h2>

          <div className="arena-actions">
            <button
              className="arena-reset-button"
              onClick={exportBenchmarkReport}
              disabled={!analytics && history.length === 0}
              title="Export benchmark analytics and history as CSV"
            >
              <FileDown size={16} />
              Export Report
            </button>

            <button
              className="arena-reset-button"
              onClick={refreshAll}
              disabled={historyLoading || analyticsLoading}
              title="Refresh analytics and history"
            >
              {historyLoading || analyticsLoading ? (
                <Loader2 size={16} className="arena-spinner" />
              ) : (
                <RefreshCw size={16} />
              )}
              Refresh
            </button>
          </div>
        </div>

        {analyticsError && <div className="arena-error">{analyticsError}</div>}

        {analyticsLoading && !analytics && (
          <p className="arena-status">Loading benchmark analytics...</p>
        )}

        {analytics && (
          <>
            {/* Summary Cards */}
            <div className="arena-result-grid arena-analytics-grid">
              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Total Comparisons</h3>
                  <BarChart3 size={18} />
                </div>
                <div className="arena-analytics-value">
                  {analytics.total_comparisons}
                </div>
                <p className="arena-status">Benchmarks completed</p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Models Tested</h3>
                  <Target size={18} />
                </div>
                <div className="arena-analytics-value">
                  {analytics.models_count}
                </div>
                <p className="arena-status">Qwen benchmark runs recorded</p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Fastest Average</h3>
                  <Gauge size={18} />
                </div>
                <div className="arena-analytics-value">
                  {analytics.fastest_model
                    ? `${fastestAverage.toFixed(2)}s`
                    : "—"}
                </div>
                <p className="arena-status">
                  {analytics.fastest_model?.model || "No benchmark data yet"}
                </p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Total Model Wins</h3>
                  <Trophy size={18} />
                </div>
                <div className="arena-analytics-value">{totalWins}</div>
                <p className="arena-status">Faster response wins recorded</p>
              </div>
            </div>

            {/* STEP 20.21 QUALITY SUMMARY */}
            <div className="arena-result-grid arena-analytics-grid">
              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Quality Leader</h3>
                  <Award size={18} />
                </div>
                <div className="arena-analytics-value">
                  {qualityLeader?.model ?? "—"}
                </div>
                <p className="arena-status">
                  {qualityLeader?.average_quality != null
                    ? `${qualityLeader.average_quality.toFixed(2)} / 10 average`
                    : "Rate benchmark responses to see results"}
                </p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Quality Wins</h3>
                  <Star size={18} />
                </div>
                <div className="arena-analytics-value">
                  {chartModels.reduce(
                    (sum, model) => sum + (model.quality_wins ?? 0),
                    0
                  )}
                </div>
                <p className="arena-status">Quality winner ratings recorded</p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Rated Comparisons</h3>
                  <Target size={18} />
                </div>
                <div className="arena-analytics-value">
                  {history.filter((item) => item.quality_a !== null && item.quality_b !== null).length}
                </div>
                <p className="arena-status">Comparisons with saved ratings</p>
              </div>

              <div className="arena-result-card arena-analytics-card">
                <div className="arena-result-title">
                  <h3>Rated Model Runs</h3>
                  <Star size={18} />
                </div>
                <div className="arena-analytics-value">
                  {chartModels.reduce(
                    (sum, model) => sum + (model.rated_runs ?? 0),
                    0
                  )}
                </div>
                <p className="arena-status">Individual responses rated</p>
              </div>
            </div>

            {/* SMART INSIGHTS */}
            <div className="arena-insights-section">
              <div className="arena-results-heading">
                <h2>
                  <Zap size={20} /> Smart Insights
                </h2>
                <p className="arena-chart-description">
                  Automatically generated from your benchmark history.
                </p>
              </div>

              {chartModels.length === 0 ? (
                <div className="arena-insights-empty">
                  Run Qwen benchmarks to generate insights.
                </div>
              ) : (
                <div className="arena-insights-grid">
                  <div className="arena-insight-card">
                    <div className="arena-insight-icon insight-trophy">
                      <Trophy size={18} />
                    </div>
                    <div className="arena-insight-label">Best Overall</div>
                    <h3>{bestOverallModel?.model ?? "—"}</h3>
                    <p>{bestOverallModel?.wins ?? 0} speed wins</p>
                  </div>

                  <div className="arena-insight-card">
                    <div className="arena-insight-icon insight-speed">
                      <Gauge size={18} />
                    </div>
                    <div className="arena-insight-label">Fastest Average</div>
                    <h3>{analytics.fastest_model?.model ?? "—"}</h3>
                    <p>
                      {analytics.fastest_model
                        ? `${analytics.fastest_model.average_time_seconds.toFixed(2)}s average`
                        : "No timing data"}
                    </p>
                  </div>

                  <div className="arena-insight-card">
                    <div className="arena-insight-icon insight-target">
                      <Target size={18} />
                    </div>
                    <div className="arena-insight-label">Most Tested</div>
                    <h3>{mostTestedModel?.model ?? "—"}</h3>
                    <p>{mostTestedModel?.total_runs ?? 0} total runs</p>
                  </div>

                  <div className="arena-insight-card">
                    <div className="arena-insight-icon insight-winrate">
                      <BarChart3 size={18} />
                    </div>
                    <div className="arena-insight-label">Win Rate Leader</div>
                    <h3>{winRateLeader?.model ?? "—"}</h3>
                    <p>{bestWinRate.toFixed(1)}% win rate</p>
                  </div>

                  <div className="arena-insight-card">
                    <div className="arena-insight-icon insight-trophy">
                      <Star size={18} />
                    </div>
                    <div className="arena-insight-label">Quality Leader</div>
                    <h3>{qualityLeader?.model ?? "—"}</h3>
                    <p>
                      {qualityLeader?.average_quality != null
                        ? `${qualityLeader.average_quality.toFixed(2)} / 10 average quality`
                        : "No ratings yet"}
                    </p>
                  </div>
                </div>
              )}

              {chartModels.length > 0 && (
                <div className="arena-insight-summary">
                  <Zap size={16} />
                  <p>
                    {bestOverallModel && mostTestedModel && analytics.fastest_model
                      ? `${bestOverallModel.model} leads in speed wins (${bestOverallModel.wins}). ${analytics.fastest_model.model} has the fastest average response at ${analytics.fastest_model.average_time_seconds.toFixed(2)} seconds. ${mostTestedModel.model} has the most runs (${mostTestedModel.total_runs}). ${
                          qualityLeader?.average_quality != null
                            ? `${qualityLeader.model} leads in response quality with ${qualityLeader.average_quality.toFixed(2)}/10.`
                            : "Rate responses to identify the quality leader."
                        }`
                      : "Run more Qwen benchmarks to generate performance insights."}
                  </p>
                </div>
              )}
            </div>

            {/* CHARTS */}
            {chartModels.length > 0 && (
              <div className="arena-charts-section">
                <div className="arena-results-heading">
                  <h2>
                    <BarChart3 size={20} /> Benchmark Visualizations
                  </h2>
                </div>

                <div className="arena-charts-grid">
                  {/* Chart 1: Win Distribution */}
                  <div className="arena-chart-card">
                    <div className="arena-chart-heading">
                      <Trophy size={18} />
                      <h3>Win Distribution</h3>
                    </div>
                    <p className="arena-chart-description">
                      Faster-response wins recorded per model.
                    </p>
                    <div className="arena-chart-bars">
                      {chartModels.map((model) => (
                        <div className="arena-chart-row" key={`wins-${model.model}`}>
                          <div className="arena-chart-label" title={model.model}>
                            {model.model}
                          </div>
                          <div className="arena-chart-track">
                            <div
                              className="arena-chart-bar arena-win-bar"
                              style={{ width: `${(model.wins / maxWins) * 100}%` }}
                            />
                          </div>
                          <span className="arena-chart-value">{model.wins}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Chart 2: Response Time */}
                  <div className="arena-chart-card">
                    <div className="arena-chart-heading">
                      <Clock size={18} />
                      <h3>Average Response Time</h3>
                    </div>
                    <p className="arena-chart-description">
                      Average inference time in seconds. Lower is better.
                    </p>
                    <div className="arena-chart-bars">
                      {chartModels.map((model) => (
                        <div className="arena-chart-row" key={`time-${model.model}`}>
                          <div className="arena-chart-label" title={model.model}>
                            {model.model}
                          </div>
                          <div className="arena-chart-track">
                            <div
                              className="arena-chart-bar arena-time-bar"
                              style={{
                                width: `${(model.average_time_seconds / maxResponseTime) * 100}%`,
                              }}
                            />
                          </div>
                          <span className="arena-chart-value">
                            {model.average_time_seconds.toFixed(2)}s
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Chart 3: Runs and Wins */}
                  <div className="arena-chart-card arena-overview-chart">
                    <div className="arena-chart-heading">
                      <Gauge size={18} />
                      <h3>Performance Overview</h3>
                    </div>
                    <p className="arena-chart-description">
                      Model runs compared with faster-response wins.
                    </p>
                    <div className="arena-overview-legend">
                      <span>
                        <i className="arena-legend-runs" />Runs
                      </span>
                      <span>
                        <i className="arena-legend-wins" />Wins
                      </span>
                    </div>
                    <div className="arena-chart-bars">
                      {chartModels.map((model) => (
                        <div className="arena-overview-row" key={`overview-${model.model}`}>
                          <div className="arena-chart-label" title={model.model}>
                            {model.model}
                          </div>
                          <div className="arena-overview-bars">
                            <div className="arena-overview-track">
                              <div
                                className="arena-overview-bar arena-runs-bar"
                                style={{ width: `${(model.total_runs / maxRuns) * 100}%` }}
                              />
                            </div>
                            <div className="arena-overview-track">
                              <div
                                className="arena-overview-bar arena-wins-overview-bar"
                                style={{ width: `${(model.wins / maxRuns) * 100}%` }}
                              />
                            </div>
                          </div>
                          <div className="arena-overview-values">
                            <span>{model.total_runs}</span>
                            <span>{model.wins}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Chart 4: Average Quality */}
                  <div className="arena-chart-card">
  <div className="arena-chart-heading">
    <Star size={18} />
    <h3>Average Response Quality</h3>
  </div>

  <p className="arena-chart-description">
    Average user rating out of 10. Higher is better.
  </p>

  <div className="arena-chart-bars">
    {chartModels
      .filter((model) => model.average_quality !== null)
      .map((model) => (
        <div className="arena-chart-row" key={`quality-${model.model}`}>
          <div className="arena-chart-label" title={model.model}>
            {model.model}
          </div>

          <div className="arena-chart-track">
            <div
              className="arena-chart-bar arena-win-bar"
              style={{
                width: `${((model.average_quality ?? 0) / 10) * 100}%`,
              }}
            />
          </div>

          <span className="arena-chart-value">
            {(model.average_quality ?? 0).toFixed(2)}/10
          </span>
        </div>
      ))}

    {chartModels.every((model) => model.average_quality === null) && (
      <p className="arena-status">
        Save quality ratings in Benchmark History to see this chart.
      </p>
    )}
  </div>
</div>
                </div>
              </div>
            )}

            {/* MODEL LEADERBOARD */}
            <div className="arena-leaderboard-section">
              <div className="arena-results-heading">
                <h2>
                  <Trophy size={20} /> Model Leaderboard
                </h2>
                <p className="arena-chart-description">
                  Rankings based on wins, win rate, and average speed.
                </p>
              </div>

              {leaderboardModels.length === 0 ? (
                <p className="arena-status">
                  No rankings yet. Compare models to build your leaderboard.
                </p>
              ) : (
                <div className="arena-leaderboard-list">
                  {leaderboardModels.map((model, index) => {
                    const winRate =
                      model.total_runs > 0
                        ? (model.wins / model.total_runs) * 100
                        : 0;

                    return (
                      <div
                        className={`arena-leaderboard-card ${
                          index === 0 ? "arena-leaderboard-top" : ""
                        }`}
                        key={`leaderboard-${model.model}`}
                      >
                        <div className="arena-leaderboard-rank">
                          {index === 0 ? (
                            <Trophy size={22} />
                          ) : index === 1 || index === 2 ? (
                            <Medal size={22} />
                          ) : (
                            <span>{index + 1}</span>
                          )}
                        </div>

                        <div className="arena-leaderboard-info">
                          <div className="arena-leaderboard-title">
                            <h3>{model.model}</h3>
                            {index === 0 && (
                              <span className="arena-leader-badge">
                                Top Performer
                              </span>
                            )}
                            {analytics.fastest_model?.model === model.model && (
                              <span className="arena-fastest-tag">Fastest Avg</span>
                            )}
                            {qualityLeader?.model === model.model && (
                              <span className="arena-fastest-tag">Quality Leader</span>
                            )}
                          </div>

                          <div className="arena-leaderboard-stats">
                            <div className="arena-leader-stat">
                              <Trophy size={14} />
                              <span>{model.wins} wins</span>
                            </div>
                            <div className="arena-leader-stat">
                              <Target size={14} />
                              <span>{model.total_runs} runs</span>
                            </div>
                            <div className="arena-leader-stat">
                              <Zap size={14} />
                              <span>{winRate.toFixed(1)}% win rate</span>
                            </div>
                            <div className="arena-leader-stat">
                              <Clock size={14} />
                              <span>{model.average_time_seconds.toFixed(2)}s avg</span>
                            </div>
                            <div className="arena-leader-stat">
                              <Star size={14} />
                              <span>
                                {model.average_quality !== null
                                  ? `${model.average_quality.toFixed(2)}/10 quality`
                                  : "Not rated"}
                              </span>
                            </div>
                            <div className="arena-leader-stat">
                              <Award size={14} />
                              <span>{model.quality_wins ?? 0} quality wins</span>
                            </div>
                          </div>

                          <div className="arena-leader-win-track">
                            <div
                              className="arena-leader-win-fill"
                              style={{ width: `${winRate}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* INDIVIDUAL MODEL PERFORMANCE */}
            <div className="arena-analytics-models">
              <h3>Model Performance</h3>

              {analytics.model_stats.length === 0 ? (
                <p className="arena-status">
                  No benchmark data yet. Compare models to generate analytics.
                </p>
              ) : (
                <div className="arena-result-grid">
                  {analytics.model_stats.map((model) => (
                    <div
                      className="arena-result-card arena-analytics-card"
                      key={model.model}
                    >
                      <div className="arena-result-title">
                        <h3>{model.model}</h3>
                        {analytics.fastest_model?.model === model.model && (
                          <span className="arena-fastest-tag">
                            Fastest Average
                          </span>
                        )}
                        {qualityLeader?.model === model.model && (
                          <span className="arena-fastest-tag">Quality Leader</span>
                        )}
                      </div>

                      <div className="arena-metrics">
                        <div className="arena-metric">
                          <Trophy size={16} />
                          <span>{model.wins} wins</span>
                        </div>
                        <div className="arena-metric">
                          <Target size={16} />
                          <span>{model.total_runs} runs</span>
                        </div>
                      </div>

                      <div className="arena-analytics-stat">
                        <span>Average response time</span>
                        <strong>{model.average_time_seconds.toFixed(3)}s</strong>
                      </div>
                      <div className="arena-analytics-stat">
                        <span>Total inference time</span>
                        <strong>{model.total_time_seconds.toFixed(2)}s</strong>
                      </div>
                      <div className="arena-analytics-stat">
                        <span>Win rate</span>
                        <strong>
                          {model.total_runs > 0
                            ? ((model.wins / model.total_runs) * 100).toFixed(1)
                            : "0.0"}
                          %
                        </strong>
                      </div>
                      <div className="arena-analytics-stat">
                        <span>Average quality</span>
                        <strong>
                          {model.average_quality !== null
                            ? `${model.average_quality.toFixed(2)}/10`
                            : "Not rated"}
                        </strong>
                      </div>
                      <div className="arena-analytics-stat">
                        <span>Quality wins</span>
                        <strong>{model.quality_wins ?? 0}</strong>
                      </div>
                      <div className="arena-analytics-stat">
                        <span>Rated responses</span>
                        <strong>{model.rated_runs ?? 0}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ========================================== */}
      {/* BENCHMARK HISTORY */}
      {/* ========================================== */}

      <div className="arena-results arena-history-section">
        <div className="arena-results-heading">
          <h2>
            <History size={20} /> Benchmark History
          </h2>

          <div className="arena-actions">
            <button
              className="arena-reset-button"
              onClick={refreshAll}
              disabled={historyLoading || analyticsLoading}
              title="Refresh history"
            >
              {historyLoading || analyticsLoading ? (
                <Loader2 size={16} className="arena-spinner" />
              ) : (
                <RefreshCw size={16} />
              )}
              Refresh
            </button>

            <button
              className="arena-reset-button"
              onClick={handleClearHistory}
              disabled={clearingHistory || history.length === 0}
              title="Clear all history"
            >
              {clearingHistory ? (
                <Loader2 size={16} className="arena-spinner" />
              ) : (
                <Trash2 size={16} />
              )}
              Clear History
            </button>
          </div>
        </div>

        {historyError && <div className="arena-error">{historyError}</div>}

        {historyLoading && history.length === 0 && (
          <p className="arena-status">Loading benchmark history...</p>
        )}

        {!historyLoading && history.length === 0 && !historyError && (
          <p className="arena-status">
            No saved benchmarks yet. Run a Qwen benchmark to start your history.
          </p>
        )}

        {history.map((item) => {
          const draft = ratingDrafts[item.id] || {
            quality_a: item.quality_a ?? 5,
            quality_b: item.quality_b ?? 5,
          };

          const alreadyRated =
            item.quality_a !== null && item.quality_b !== null;

          const qualityWinnerName =
            item.quality_winner === "model_a"
              ? item.model_a
              : item.quality_winner === "model_b"
                ? item.model_b
                : item.quality_winner === "tie"
                  ? "Tie"
                  : null;

          return (
            <div className="arena-result-card arena-history-card" key={item.id}>
              <div className="arena-result-title">
                <h3>Benchmark #{item.id}</h3>

                <button
                  className="arena-reset-button"
                  onClick={() => handleDeleteHistory(item.id)}
                  disabled={deletingId === item.id}
                  title="Delete this benchmark"
                >
                  {deletingId === item.id ? (
                    <Loader2 size={16} className="arena-spinner" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                  Delete
                </button>
              </div>

              <div className="arena-response">
                <strong>Prompt</strong>
                <p>{item.prompt}</p>
              </div>

              <div className="arena-metrics">
                <div className="arena-metric">
                  <Clock size={16} />
                  <span>
                    {item.model_a}: {Number(item.time_a).toFixed(2)}s
                  </span>
                </div>
                <div className="arena-metric">
                  <Clock size={16} />
                  <span>
                    {item.model_b}: {Number(item.time_b).toFixed(2)}s
                  </span>
                </div>
              </div>

              <div className="arena-winner">
                <Trophy size={16} /> Faster: {item.faster_model}
              </div>

              {/* STEP 20.21 - QUALITY SCORING */}
              <div className="arena-quality-panel">
                <div className="arena-quality-heading">
                  <Star size={18} />
                  <h3>Response Quality Rating</h3>
                </div>

                <p className="arena-chart-description">
                  Rate both model responses from 1 (poor) to 10 (excellent).
                </p>

                <div className="arena-quality-ratings">
                  <div className="arena-quality-field">
                    <label>{item.model_a} Quality (1–10)</label>
                    <select
                      value={draft.quality_a}
                      onChange={(e) =>
                        updateRatingDraft(
                          item.id,
                          "quality_a",
                          Number(e.target.value)
                        )
                      }
                      disabled={ratingSavingId === item.id}
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => (
                        <option key={score} value={score}>
                          {score} / 10
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="arena-quality-field">
                    <label>{item.model_b} Quality (1–10)</label>
                    <select
                      value={draft.quality_b}
                      onChange={(e) =>
                        updateRatingDraft(
                          item.id,
                          "quality_b",
                          Number(e.target.value)
                        )
                      }
                      disabled={ratingSavingId === item.id}
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => (
                        <option key={score} value={score}>
                          {score} / 10
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="arena-actions">
                  <button
                    className="arena-compare-button"
                    onClick={() => handleSaveRating(item)}
                    disabled={ratingSavingId === item.id}
                  >
                    {ratingSavingId === item.id ? (
                      <>
                        <Loader2 size={16} className="arena-spinner" />
                        Saving Rating...
                      </>
                    ) : (
                      <>
                        <Star size={16} />
                        {alreadyRated ? "Update Quality Rating" : "Save Quality Rating"}
                      </>
                    )}
                  </button>
                </div>

                {alreadyRated && (
                  <div className="arena-quality-history">
                    <span>Saved Ratings:</span>
                    {item.model_a} {item.quality_a}/10
                    {" • "}
                    {item.model_b} {item.quality_b}/10
                  </div>
                )}

                {qualityWinnerName && (
                  <div className="arena-quality-history">
                    <Trophy size={16} />
                    <span>Quality Winner:</span> {qualityWinnerName}
                  </div>
                )}

                {ratingSuccess[item.id] && (
                  <div className="arena-quality-success">
                    {ratingSuccess[item.id]}
                  </div>
                )}

                {ratingError[item.id] && (
                  <div className="arena-error">{ratingError[item.id]}</div>
                )}
              </div>

              <p className="arena-status">
                {item.created_at
                  ? new Date(item.created_at + "Z").toLocaleString()
                  : "Date unavailable"}
              </p>

              <details>
                <summary>View saved model responses</summary>
                <div className="arena-response">
                  <h4>{item.model_a}</h4>
                  <p>{item.response_a || "No response saved."}</p>
                </div>
                <div className="arena-response">
                  <h4>{item.model_b}</h4>
                  <p>{item.response_b || "No response saved."}</p>
                </div>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}
