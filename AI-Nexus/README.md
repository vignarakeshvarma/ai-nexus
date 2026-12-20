# AI Nexus


## Single-model configuration

AI Nexus is configured to use **Qwen 2.5 1.5B** (`qwen2.5:1.5b`) across AI Chat Studio, Model Arena, RAG Knowledge Base, and Prompt Studio. The backend exposes this model only, so other installed Ollama models are not selectable in the workspace.

Before starting the application, make sure Ollama is running and install the model once:

```bash
ollama pull qwen2.5:1.5b
```

The backend `.env` sets `CHAT_MODEL=qwen2.5:1.5b`, keeps the model warm for 10 minutes after use, and caps each response at 512 generated tokens to balance response speed and completeness. Actual latency depends on your CPU/GPU, available memory, prompt size, and whether the model is already loaded.

Model Arena now runs two consecutive tests against the same model and records their latency and responses; it no longer compares different models.
