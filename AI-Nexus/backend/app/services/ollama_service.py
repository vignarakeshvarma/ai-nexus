
import requests
import os

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
CHAT_MODEL = os.getenv("CHAT_MODEL", "qwen2.5:1.5b")
NUM_PREDICT = int(os.getenv("OLLAMA_NUM_PREDICT", "512"))


def get_ollama_models():
    """Fetch available models from Ollama."""
    try:
        response = requests.get(
            f"{OLLAMA_URL}/api/tags",
            timeout=10
        )
        response.raise_for_status()
        models = response.json().get("models", [])
        # AI Nexus intentionally runs one consistent model across every module.
        return [model for model in models if model.get("name") == CHAT_MODEL]

    except requests.RequestException as e:
        raise Exception(f"Unable to connect to Ollama: {e}")


def chat_with_ollama(messages: list, model: str = None):
    """Send conversation history to a local Ollama model."""

    selected_model = model or CHAT_MODEL

    try:
        response = requests.post(
            f"{OLLAMA_URL}/api/chat",
            json={
                "model": selected_model,
                "messages": messages,
                "stream": False,
                "keep_alive": "10m",
                "options": {"num_predict": NUM_PREDICT, "temperature": 0.2}
            },
            timeout=300
        )

        response.raise_for_status()
        data = response.json()

        return data["message"]["content"]

    except requests.RequestException as e:
        raise Exception(f"Ollama chat request failed: {e}")


from time import perf_counter


def compare_models(prompt: str, model_a: str, model_b: str):
    """Benchmark two consecutive runs of the single configured model."""
    from time import perf_counter

    def run_once(label: str):
        start_time = perf_counter()
        try:
            answer = chat_with_ollama([{"role": "user", "content": prompt}], CHAT_MODEL)
            elapsed = round(perf_counter() - start_time, 3)
            return {"model": f"{CHAT_MODEL} · {label}", "response": answer,
                    "time_seconds": elapsed, "error": None}
        except Exception as exc:
            elapsed = round(perf_counter() - start_time, 3)
            return {"model": f"{CHAT_MODEL} · {label}", "response": "",
                    "time_seconds": elapsed, "error": str(exc)}

    first = run_once("Run 1")
    second = run_once("Run 2")
    faster = "Run 1" if first["time_seconds"] <= second["time_seconds"] else "Run 2"
    return {"results": [first, second], "faster_model": f"{CHAT_MODEL} ({faster})"}
