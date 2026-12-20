"""Keyword taxonomy for tech term detection."""
import re
from typing import Pattern

TAXONOMY: dict[str, list[str]] = {
    "Languages": [
        "Python", "Rust", "Go", "TypeScript", "JavaScript", "Zig", "Kotlin",
        "Swift", "Elixir", "Haskell", "Ruby", "Java", "C++", "C#", "Scala",
        "Clojure", "Erlang", "OCaml", "F#", "Nim", "Crystal", "Julia",
        "R", "Lua", "Dart", "PHP", "Perl",
    ],
    "Frameworks": [
        "Next.js", "FastAPI", "Django", "Rails", "Spring", "Svelte", "Remix",
        "Astro", "Laravel", "NestJS", "Nuxt", "SvelteKit",
        "Flask", "FastHTML", "Litestar", "Hono", "Elysia", "Bun",
        "React", "Vue", "Angular", "Qwik",
    ],
    "Tools": [
        "Docker", "Kubernetes", "Terraform", "dbt", "Kafka", "Airflow",
        "Prefect", "Grafana", "Prometheus", "Helm", "Ansible", "Pulumi",
        "Nix", "Git", "GitHub", "GitLab", "Nginx", "Caddy", "Traefik",
        "Redis", "Elasticsearch", "OpenTelemetry", "Jaeger", "Temporal",
        "uv", "ruff", "mypy", "Pydantic",
    ],
    "AI/ML": [
        "LLM", "GPT", "Claude", "Gemini", "PyTorch", "JAX", "Ollama",
        "RAG", "fine-tuning", "TensorFlow", "Hugging Face", "Llama",
        "Mistral", "Whisper", "Stable Diffusion", "RLHF", "LoRA", "QLoRA",
        "embedding", "vector search", "transformer", "diffusion model",
        "multimodal", "agentic", "MCP",
    ],
    "Platforms": [
        "Supabase", "Vercel", "Railway", "Fly.io", "MotherDuck", "Neon",
        "PlanetScale", "Cloudflare", "AWS", "GCP", "Azure", "Render",
        "Netlify", "Heroku", "DigitalOcean", "Hetzner", "Tailscale",
        "Coolify", "Kamal",
    ],
    "Companies": [
        "Anthropic", "OpenAI", "Google DeepMind", "Databricks", "Snowflake",
        "HashiCorp", "JetBrains", "Grafana Labs", "Confluent", "dbt Labs", "Posit",
    ],
}

# Full patterns for keywords that are also common words: R needs a word saying it is the
# language, and Go must not be the verb.
AMBIGUOUS: dict[str, str] = {
    "Go": r"(?<!\w)G[oO](?!\w)(?!\s+(?i:to|ahead|back|through|away|home|on|off|up|down|out|in|over|under))",
    "R": r"(?<!\w)R(?=\s+(?i:language|programming|package|cran|tidyverse|\d))",
}

# Other capitalisations of these name something else: ReAct, LoRa radio, ARM NEON.
EXACT_CASE = {"React", "LoRA", "Neon"}

# Title Case phrases that hold a keyword but name something else, each found in 10 or more
# stories. Detection removes them from a title first. "Gemini 4 Neon" is a Gemini model, and
# "UV" in capitals is ultraviolet light, while the Python tool is written uv.
NOT_KEYWORDS = re.compile(
    r"\b(?:Pok[eé]mon Go|Legion Go|Let(?:ting)? Go|Could Go|Will Go|You Go|Not Go"
    r"|Go Wrong|Go Public|Go After|Go Brr+|Go-To"
    r"|Taylor Swift|Jonathan Swift|Spring \d{4}|Spring Festival|Crystal Ball|Crystal Palace"
    r"|Franz Kafka|Asahi Remix|Claude Shannon"
    r"|Gemini Protocol|(?<=\d )Neon|(?-i:UV))\b",
    re.IGNORECASE,
)

# Build lookup: keyword -> category
KEYWORD_TO_CATEGORY: dict[str, str] = {
    kw: cat
    for cat, keywords in TAXONOMY.items()
    for kw in keywords
}


def _compile(kw: str) -> Pattern:
    """A keyword spelled with a capital keeps its first letter's case, so "go wrong" is not Go
    but "Gitlab" is GitLab; an all-lowercase keyword matches in any case."""
    if kw in AMBIGUOUS:
        return re.compile(AMBIGUOUS[kw])
    word = re.escape(kw) if kw in EXACT_CASE else rf"{re.escape(kw[0])}(?i:{re.escape(kw[1:])})"
    # No end boundary after a symbol, so "C++20" still counts as C++. An all-caps or
    # all-lowercase keyword also matches its plural ("LLMs"); Title Case ones do not, so the
    # verbs "Reacts" and "Renders" stay out.
    if not kw[-1].isalnum():
        end = ""
    else:
        end = r"s?(?!\w)" if kw.isupper() or kw.islower() else r"(?!\w)"
    return re.compile(rf"(?<!\w){word}{end}", re.IGNORECASE if kw.islower() else 0)


PATTERNS: dict[str, Pattern] = {kw: _compile(kw) for kw in KEYWORD_TO_CATEGORY}
