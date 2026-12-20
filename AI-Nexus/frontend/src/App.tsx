
import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  BrainCircuit,
  Database,
  Home,
  Layers,
  Network,
  Settings,
  ShieldCheck,
  Sparkles,
  Zap,
  ArrowLeft,
  Menu,
  X,
} from "lucide-react";
import "./App.css";
import AIChat from "./components/AIChat";
import ModelArena from "./components/ModelArena";
import KnowledgeBase from "./components/KnowledgeBase";
import PromptStudio from "./components/PromptStudio";

type Health = {
  status: string;
  application: string;
  backend: string;
  ai_engine: string;
};

type View =
  | "overview"
  | "chat"
  | "arena"
  | "knowledge"
  | "prompts"
  | "modules"
  | "learning"
  | "system"
  | "privacy"
  | "settings";

const modules = [
  {
    name: "AI Chat Studio",
    description: "Chat with your local AI assistant and manage conversations.",
    icon: Bot,
    status: "Available",
    view: "chat" as View,
  },
  {
    name: "Model Arena",
    description: "Benchmark Qwen response speed, latency, and answer quality.",
    icon: BrainCircuit,
    status: "Available",
    view: "arena" as View,
  },
  {
    name: "RAG Knowledge Base",
    description: "Upload documents, search files, and chat with your knowledge.",
    icon: Database,
    status: "Available",
    view: "knowledge" as View,
  },
  {
    name: "Prompt Studio",
    description: "Create, test, save, and organize reusable AI prompts.",
    icon: Sparkles,
    status: "Available",
    view: "prompts" as View,
  },
];

const learningTopics = [
  {
    name: "Python for AI",
    description: "Learn Python fundamentals, data structures, and AI libraries.",
    level: "Beginner",
  },
  {
    name: "LLMs & Prompt Engineering",
    description: "Understand language models and build better prompts.",
    level: "Beginner",
  },
  {
    name: "Retrieval-Augmented Generation",
    description: "Explore embeddings, retrieval, chunking, and RAG systems.",
    level: "Intermediate",
  },
  {
    name: "AI Agents & Tool Calling",
    description: "Learn agent concepts, tool use, and AI automation.",
    level: "Intermediate",
  },
  {
    name: "Model Evaluation",
    description: "Compare AI response quality, latency, and reliability.",
    level: "Intermediate",
  },
  {
    name: "Model Context Protocol",
    description: "Understand MCP servers, tools, resources, and connections.",
    level: "Advanced",
  },
];

function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeView, setActiveView] = useState<View>("overview");

  const navigateTo = (view: View) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    let active = true;

    async function checkBackend() {
      try {
        const response = await fetch("http://127.0.0.1:8000/api/health");

        if (!response.ok) throw new Error("Backend request failed");

        const data: Health = await response.json();
        if (active) setHealth(data);
      } catch {
        if (active) setHealth(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    checkBackend();
    const interval = window.setInterval(checkBackend, 10000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const connected = health?.status === "healthy";

  const statusText = loading
    ? "Checking..."
    : connected
    ? "Backend Connected"
    : "Backend Offline";

  const StatusIndicator = () => (
    <div className="topbar-status">
      <span className={`status-dot ${connected ? "online" : "offline"}`} />
      {statusText}
    </div>
  );

  const PageHeader = ({
    breadcrumb,
    title,
  }: {
    breadcrumb: string;
    title: string;
  }) => (
    <header className="topbar">
      <div>
        <span className="breadcrumb">{breadcrumb}</span>
        <h1>{title}</h1>
      </div>
      <StatusIndicator />
    </header>
  );

  const BackButton = () => (
    <button className="chat-back-button" onClick={() => navigateTo("overview")}>
      <ArrowLeft size={16} /> Back to Overview
    </button>
  );

  return (
    <div className="app-shell">
      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <button
          className="mobile-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <BrainCircuit size={25} />
          </div>
          <div>
            <h2>AI NEXUS</h2>
            <span>DEVELOPMENT STUDIO</span>
          </div>
          <button
            className="mobile-sidebar-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="navigation">
          <button className={`nav-item ${activeView === "overview" ? "active" : ""}`} onClick={() => navigateTo("overview")}>
            <Home size={18} /> Overview
          </button>
          <button className={`nav-item ${activeView === "chat" ? "active" : ""}`} onClick={() => navigateTo("chat")}>
            <Bot size={18} /> AI Chat Studio
          </button>
          <button className={`nav-item ${activeView === "arena" ? "active" : ""}`} onClick={() => navigateTo("arena")}>
            <BrainCircuit size={18} /> Model Arena
          </button>
          <button className={`nav-item ${activeView === "knowledge" ? "active" : ""}`} onClick={() => navigateTo("knowledge")}>
            <Database size={18} /> Knowledge Base
          </button>
          <button className={`nav-item ${activeView === "prompts" ? "active" : ""}`} onClick={() => navigateTo("prompts")}>
            <Sparkles size={18} /> Prompt Studio
          </button>
        </nav>


        <div className="sidebar-bottom">
          <div className="offline-card">
            <ShieldCheck size={19} />
            <div>
              <strong>Privacy First</strong>
              <span>Your AI workspace</span>
            </div>
          </div>
          <span className="version">AI Nexus v0.2.0 · Local AI</span>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        {/* Mobile menu */}
        <button
          className="mobile-menu-toggle"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
        >
          <Menu size={22} />
          <span>AI Nexus</span>
        </button>

        {/* OVERVIEW */}
        {activeView === "overview" ? (
          <>
            <PageHeader breadcrumb="WORKSPACE / OVERVIEW" title="Welcome to AI Nexus" />

            <section className="hero">
              <div className="hero-content">
                <span className="eyebrow">
                  <Zap size={14} /> YOUR AI DEVELOPMENT WORKSPACE
                </span>
                <h2>
                  One model.
                  <br />
                  <span>Four focused tools.</span>
                </h2>
                <p>
                  Use one fast local AI model across chat, benchmarking, document retrieval,
                  and reusable prompt workflows.
                </p>
                <button
                  className="primary-button"
                  onClick={() => document.getElementById("modules")?.scrollIntoView({ behavior: "smooth" })}
                >
                  Explore AI Modules <Sparkles size={16} />
                </button>
              </div>
              <div className="hero-graphic">
                <div className="orbit orbit-one" />
                <div className="orbit orbit-two" />
                <div className="core">
                  <BrainCircuit size={58} />
                </div>
                <div className="orbit-node node-one"><Bot /></div>
                <div className="orbit-node node-two"><Database /></div>
                <div className="orbit-node node-three"><Network /></div>
              </div>
            </section>

            <section className="stats-grid" id="system">
              <div className="stat-card">
                <span>Backend Status</span>
                <strong className={connected ? "green-text" : "red-text"}>
                  {loading ? "Checking..." : connected ? "Connected" : "Offline"}
                </strong>
                <small>FastAPI service</small>
              </div>
              <div className="stat-card">
                <span>AI Engine</span>
                <strong>{health?.ai_engine ?? "Unknown"}</strong>
                <small>Ollama local engine</small>
              </div>
              <div className="stat-card">
                <span>AI Modules</span>
                <strong>{modules.length}</strong>
                <small>Workspace modules</small>
              </div>
              <div className="stat-card">
                <span>Workspace Mode</span>
                <strong>Offline-first</strong>
                <small>Privacy-focused architecture</small>
              </div>
            </section>

            <section className="modules-section" id="modules">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">YOUR TOOLKIT</span>
                  <h2>Explore AI Modules</h2>
                </div>
                <span className="module-count">04 MODULES</span>
              </div>
              <div className="module-grid">
                {modules.map((module) => {
                  const Icon = module.icon;
                  const isAvailable = module.status === "Available";
                  return (
                    <article
                      className={`module-card ${isAvailable ? "module-card-active" : ""}`}
                      key={module.name}
                      role={isAvailable ? "button" : undefined}
                      tabIndex={isAvailable ? 0 : undefined}
                      onClick={() => isAvailable && navigateTo(module.view)}
                      onKeyDown={(event) => {
                        if (isAvailable && (event.key === "Enter" || event.key === " ")) {
                          event.preventDefault();
                          navigateTo(module.view);
                        }
                      }}
                    >
                      <div className="module-icon"><Icon size={22} /></div>
                      <span className="module-status">{module.status}</span>
                      <h3>{module.name}</h3>
                      <p>{module.description}</p>
                      <span className="module-link">
                        Open module <span>→</span>
                      </span>
                    </article>
                  );
                })}
              </div>
            </section>

            <footer className="footer">
              <span>AI NEXUS · OFFLINE-FIRST AI DEVELOPMENT STUDIO</span>
              <span>Built for exploration and learning <Sparkles size={13} /></span>
            </footer>
          </>
        ) : activeView === "chat" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="WORKSPACE / AI CHAT STUDIO" title="AI Chat Studio" />
            <BackButton />
            <div className="chat-component-container"><AIChat /></div>
          </section>
        ) : activeView === "arena" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="WORKSPACE / MODEL ARENA" title="Model Arena" />
            <BackButton />
            <ModelArena />
          </section>
        ) : activeView === "prompts" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="WORKSPACE / PROMPT STUDIO" title="Prompt Studio" />
            <BackButton />
            <PromptStudio />
          </section>
        ) : activeView === "knowledge" ? (
          <KnowledgeBase onBack={() => navigateTo("overview")} />
        ) : activeView === "modules" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="WORKSPACE / AI MODULES" title="AI Modules" />
            <BackButton />
            <div className="module-grid">
              {modules.map((module) => {
                const Icon = module.icon;
                return (
                  <article className="module-card" key={module.name}>
                    <div className="module-icon"><Icon size={22} /></div>
                    <span className="module-status">{module.status}</span>
                    <h3>{module.name}</h3>
                    <p>{module.description}</p>
                  </article>
                );
              })}
            </div>
          </section>
        ) : activeView === "learning" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="WORKSPACE / LEARNING LAB" title="Learning Lab" />
            <BackButton />
            <div className="module-grid">
              {learningTopics.map((topic) => (
                <article className="module-card" key={topic.name}>
                  <div className="module-icon"><Layers size={22} /></div>
                  <span className="module-status">{topic.level}</span>
                  <h3>{topic.name}</h3>
                  <p>{topic.description}</p>
                </article>
              ))}
            </div>
          </section>
        ) : activeView === "system" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="MONITORING / SYSTEM" title="System Monitor" />
            <BackButton />
            <div className="stats-grid">
              <div className="stat-card">
                <span>Backend API</span>
                <strong className={connected ? "green-text" : "red-text"}>{connected ? "Online" : "Offline"}</strong>
                <small>FastAPI health endpoint</small>
              </div>
              <div className="stat-card">
                <span>AI Engine</span>
                <strong>{health?.ai_engine || "Unknown"}</strong>
                <small>Local inference engine</small>
              </div>
              <div className="stat-card">
                <span>Application</span>
                <strong>{health?.application || "AI Nexus"}</strong>
                <small>Frontend workspace</small>
              </div>
              <div className="stat-card">
                <span>Connection Status</span>
                <strong>{loading ? "Checking..." : connected ? "Healthy" : "Unavailable"}</strong>
                <small>Refreshes every 10 seconds</small>
              </div>
            </div>
            <div className="module-grid">
              <article className="module-card">
                <div className="module-icon"><Activity size={22} /></div>
                <span className="module-status">{connected ? "Connected" : "Disconnected"}</span>
                <h3>Backend Health</h3>
                <p>{health?.backend || "Backend service health is unavailable."}</p>
              </article>
              <article className="module-card">
                <div className="module-icon"><Database size={22} /></div>
                <span className="module-status">Runtime</span>
                <h3>Local AI Architecture</h3>
                <p>Frontend → FastAPI → Ollama local model runtime.</p>
              </article>
            </div>
          </section>
        ) : activeView === "privacy" ? (
          <section className="chat-page">
            <PageHeader breadcrumb="PREFERENCES / PRIVACY" title="Privacy & Security" />
            <BackButton />
            <div className="module-grid">
              {[
                ["Local AI Processing", "AI requests can be processed by your locally running Ollama instance.", "LOCAL AI"],
                ["Local Backend", "The frontend connects to your FastAPI backend on your own computer.", "127.0.0.1"],
                ["Knowledge Documents", "Uploaded documents are handled by your local application backend.", "LOCAL FILES"],
                ["Privacy-first Design", "AI Nexus is designed around local tools and your own workspace.", "PRIVACY"],
              ].map(([title, description, label]) => (
                <article className="module-card" key={title}>
                  <div className="module-icon"><ShieldCheck size={22} /></div>
                  <span className="module-status">{label}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="chat-page">
            <PageHeader breadcrumb="PREFERENCES / SETTINGS" title="Settings" />
            <BackButton />
            <div className="module-grid">
              <article className="module-card">
                <div className="module-icon"><Settings size={22} /></div>
                <span className="module-status">APPLICATION</span>
                <h3>AI Nexus</h3>
                <p>Offline-first AI Development Studio · Version 0.2.0</p>
              </article>
              <article className="module-card">
                <div className="module-icon"><Zap size={22} /></div>
                <span className="module-status">AI RUNTIME</span>
                <h3>Ollama</h3>
                <p>Local AI runtime · localhost:11434</p>
              </article>
              <article className="module-card">
                <div className="module-icon"><Activity size={22} /></div>
                <span className="module-status">API SERVER</span>
                <h3>FastAPI</h3>
                <p>Backend service · localhost:8000</p>
              </article>
              <article className="module-card">
                <div className="module-icon"><BrainCircuit size={22} /></div>
                <span className="module-status">WORKSPACE</span>
                <h3>Local AI</h3>
                <p>Local model experimentation and document intelligence workspace.</p>
              </article>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
