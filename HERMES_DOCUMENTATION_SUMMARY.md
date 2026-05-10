# Hermes AI Plugin Development Documentation Summary

**Date:** May 10, 2026  
**Source:** Official Hermes Agent repositories and documentation  
**Repository:** https://github.com/NousResearch/hermes-agent

---

## 1. Official Documentation URLs

### Main Resources
- **Official Docs Hub:** https://hermes-agent.nousresearch.com/docs/
- **GitHub Repository:** https://github.com/NousResearch/hermes-agent
- **Discord Community:** https://discord.gg/NousResearch
- **Skills Hub:** https://agentskills.io/

### Machine-Readable Documentation (for LLMs)
- **Indexed Documentation:** https://hermes-agent.nousresearch.com/docs/llms.txt (~17 KB)
- **Full Documentation:** https://hermes-agent.nousresearch.com/docs/llms-full.txt (~1.8 MB)

### Key Developer Documentation Pages
- **Tool Definition Guide:** [Adding Tools](https://hermes-agent.nousresearch.com/docs/developer-guide/adding-tools)
- **Creating Providers:** [Adding Providers](https://hermes-agent.nousresearch.com/docs/developer-guide/adding-providers)
- **Skill Creation:** [Creating Skills](https://hermes-agent.nousresearch.com/docs/developer-guide/creating-skills)
- **Plugin Development:** [Build a Hermes Plugin](https://hermes-agent.nousresearch.com/docs/guides/build-a-hermes-plugin)
- **Plugin Features:** [Plugins Guide](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins)

---

## 2. Plugin Development Patterns

### Official Plugin Template Repository
**Name:** `hermes-plugin-template`  
**URL:** https://github.com/Atemndobs/hermes-plugin-template  
**Type:** Dashboard plugin starter scaffold

**Structure:**
```
dashboard/
  manifest.json       # Plugin metadata (name, icon, tab path, slots)
  plugin_api.py       # FastAPI router → /api/plugins/<name>/...
  dist/index.js       # React component bundle (no build step)
README.md
LICENSE
```

### Key Features from Template:
- **No webpack, no TypeScript, no build pipeline**
- Frontend is a plain IIFE that reads `window.__HERMES_PLUGIN_SDK__`
- Uses shadcn/ui components
- Auth-aware fetch wrapper included
- Python FastAPI router pattern

---

## 3. Tool Schema Definition Format

### Tool Schema Structure (JSON)
```json
{
  "name": "tool_name",
  "description": "Human-readable description for LLM",
  "parameters": {
    "type": "object",
    "properties": {
      "param_name": {
        "type": "string|integer|boolean|array|object",
        "description": "Parameter description",
        "default": "value",
        "minimum": 1,
        "maximum": 100,
        "items": {"type": "string"}
      }
    },
    "required": ["param_name"]
  }
}
```

### Real-World Example: Terminal Tool
**Location:** `/tools/terminal_tool.py`

```python
TERMINAL_SCHEMA = {
    "name": "terminal",
    "description": TERMINAL_TOOL_DESCRIPTION,
    "parameters": {
        "type": "object",
        "properties": {
            "command": {
                "type": "string",
                "description": "The command to execute on the VM"
            },
            "background": {
                "type": "boolean",
                "description": "Run in background",
                "default": False
            },
            "timeout": {
                "type": "integer",
                "description": "Max seconds to wait",
                "minimum": 1
            },
            "workdir": {
                "type": "string",
                "description": "Working directory (absolute path)"
            },
            "pty": {
                "type": "boolean",
                "description": "Run in pseudo-terminal mode",
                "default": False
            },
            "notify_on_complete": {
                "type": "boolean",
                "description": "Notify when background process finishes",
                "default": False
            }
        },
        "required": ["command"]
    }
}
```

### Real-World Example: Web Tools
**Location:** `/tools/web_tools.py`

```python
WEB_SEARCH_SCHEMA = {
    "name": "web_search",
    "description": "Search the web for information...",
    "parameters": {
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "Search query (supports backend operators like site:, filetype:, etc.)"
            },
            "limit": {
                "type": "integer",
                "description": "Maximum results to return",
                "minimum": 1,
                "maximum": 100,
                "default": 5
            }
        },
        "required": ["query"]
    }
}
```

---

## 4. Tool Registration Pattern

### Tool Registry System
**File:** `tools/registry.py`

```python
from tools.registry import registry

registry.register(
    name="tool_name",
    toolset="toolset_name",
    schema=TOOL_SCHEMA,
    handler=lambda args, **kw: tool_handler(args.get("param")),
    check_fn=check_tool_requirements,  # Optional: availability check
    emoji="🔧",
    max_result_size_chars=100_000
)
```

### Handler Pattern
```python
def _handle_terminal(args, **kw):
    return terminal_tool(
        command=args.get("command"),
        background=args.get("background", False),
        timeout=args.get("timeout"),
        task_id=kw.get("task_id"),
        workdir=args.get("workdir"),
        pty=args.get("pty", False),
        notify_on_complete=args.get("notify_on_complete", False),
        watch_patterns=args.get("watch_patterns")
    )

registry.register(
    name="terminal",
    toolset="terminal",
    schema=TERMINAL_SCHEMA,
    handler=_handle_terminal,
    check_fn=check_terminal_requirements,
    emoji="💻",
    max_result_size_chars=100_000
)
```

---

## 5. Authentication & Secret Management Best Practices

### Environment Variables for Configuration
```python
# Web tools example
FIRECRAWL_API_KEY = os.getenv("FIRECRAWL_API_KEY", "").strip()
FIRECRAWL_API_URL = os.getenv("FIRECRAWL_API_URL", "").strip()

# SSH backend
SSH_HOST = os.getenv("TERMINAL_SSH_HOST", "")
SSH_USER = os.getenv("TERMINAL_SSH_USER", "")
SSH_KEY = os.getenv("TERMINAL_SSH_KEY", "")
```

### Validation Pattern
```python
def _get_direct_firecrawl_config() -> Optional[tuple]:
    """Return explicit direct Firecrawl kwargs + cache key, or None when unset."""
    api_key = os.getenv("FIRECRAWL_API_KEY", "").strip()
    api_url = os.getenv("FIRECRAWL_API_URL", "").strip().rstrip("/")
    
    if not api_key and not api_url:
        return None
    
    kwargs = {}
    if api_key:
        kwargs["api_key"] = api_key
    if api_url:
        kwargs["api_url"] = api_url
    
    return kwargs, ("direct", api_url or None, api_key or None)
```

### Secret Redaction
```python
from agent.redact import redact_sensitive_text

# Redact secrets from command output
output = redact_sensitive_text(output.strip()) if output else ""
```

### SSRF Protection Pattern
```python
from tools.url_safety import is_safe_url

if not is_safe_url(url):
    return json.dumps({
        "error": "Blocked: URL targets a private or internal network address"
    })
```

### Request Validation Pattern
```python
def _validate_workdir(workdir: str) -> str | None:
    """Reject workdir values with shell metacharacters."""
    _WORKDIR_SAFE_RE = re.compile(r'^[A-Za-z0-9/\\:_\-.~ +@=,]+$')
    
    if not _WORKDIR_SAFE_RE.match(workdir):
        return f"Blocked: workdir contains disallowed character"
    return None
```

---

## 6. Existing Plugin Examples

### Major Plugin Repositories

#### 1. **Skill Factory** (Meta-skill generator)
- **URL:** https://github.com/Romanescu11/hermes-skill-factory
- **Stars:** 256
- **Purpose:** Watches workflows, auto-generates reusable skills
- **Key Pattern:** Both SKILL.md (AI instructions) and plugin.py (slash commands)

#### 2. **Official Plugin Template**
- **URL:** https://github.com/Atemndobs/hermes-plugin-template
- **Type:** Dashboard plugin scaffold
- **Includes:** FastAPI router + React UI

#### 3. **Search Plugins**
- **Brave Search:** https://github.com/rabilrbl/hermes-brave-search-plugin
- **Architecture:** Native plugin integrating search APIs

#### 4. **Integration Plugins**
- **Telegram:** hermes-plugin-line (LINE Messaging API)
- **Social Media:** hermes-tweet (X/Twitter automation via Xquik)
- **Cloud:** hermes-openwebui-platform (Open WebUI integration)
- **Time Tracking:** hermes-klokkan-plugin (Klokkan integration)

#### 5. **Memory & Storage Plugins**
- **hermes-membase:** Persistent AI memory (Python)
- **mimir-well:** AI memory database with Ebbinghaus decay
- **kista:** Self-owned encrypted credential vault

#### 6. **Specialized Plugins**
- **Model Discipline:** bounded runbook-driven workflows for small models
- **Context Notifier:** Context usage notifications for messaging gateways
- **Skill View:** Skill discovery and management middleware

---

## 7. Tool Definition Best Practices

### From Terminal Tool Implementation
**Key Pattern: Result Format**
```python
result_dict = {
    "output": output,           # Command stdout
    "exit_code": returncode,    # Exit code (0 = success)
    "error": None,              # Error message if failed
    "approval": approval_note,  # (Optional) approval metadata
    "exit_code_meaning": exit_note  # (Optional) interpret codes
}

return json.dumps(result_dict, ensure_ascii=False)
```

### From Web Tools Implementation
**Key Pattern: Async Tool Support**
```python
async def web_extract_tool(
    urls: List[str],
    format: str = None,
    use_llm_processing: bool = True,
    model: Optional[str] = None
) -> str:
    """Return JSON string with extracted content."""
    # SSRF protection
    # Website policy checks
    # Content extraction
    # Optional LLM summarization
    return json.dumps(response, ensure_ascii=False)
```

---

## 8. Plugin Lifecycle & Hooks

### Built-in Plugin Hooks
**From:** `/plugins/` (lifecycle-based)

Available hook points:
- Pre-execution hooks
- Post-execution hooks
- Error handling hooks
- Session start/end hooks

### Plugin Loading Pattern
```python
# Hermes auto-discovers plugins from ~/.hermes/plugins/
# Each plugin must define:
# - name: unique identifier
# - schema: tool definitions
# - handler: execution function
# - check_fn: requirements check
```

---

## 9. Toolsets System

### Toolset Composition
**From:** `toolsets.py`

```python
TOOLSETS = {
    "web": {
        "description": "Web research and content extraction tools",
        "tools": ["web_search", "web_extract"],
        "includes": []
    },
    "debugging": {
        "description": "Debugging and troubleshooting toolkit",
        "tools": ["terminal", "process"],
        "includes": ["web", "file"]  # Compose from other toolsets
    }
}
```

### Tool Availability Checking
```python
def check_web_api_key() -> bool:
    """Check whether the configured web backend is available."""
    configured = _load_web_config().get("backend", "").lower().strip()
    if configured in ("exa", "parallel", "firecrawl", "tavily", ...):
        return _is_backend_available(configured)
    return any(_is_backend_available(backend) for backend in (...))
```

---

## 10. Configuration Pattern

### Tool Configuration from YAML
```python
def _load_web_config() -> dict:
    """Load the web: section from ~/.hermes/config.yaml."""
    try:
        from hermes_cli.config import load_config
        return load_config().get("web", {})
    except (ImportError, Exception):
        return {}

backend = _load_web_config().get("backend") or "firecrawl"  # Default
```

---

## 11. Error Handling & Reporting

### Standardized Error Response
```python
def tool_error(error_msg: str, success: bool = False) -> str:
    return json.dumps({
        "success": success,
        "error": error_msg
    }, ensure_ascii=False)
```

### Approval System for Dangerous Operations
```python
from tools.approval import check_all_command_guards

approval = _check_all_guards(command, env_type)
if not approval["approved"]:
    if approval.get("status") == "approval_required":
        return json.dumps({
            "status": "approval_required",
            "command": approval.get("command"),
            "description": approval.get("description"),
            "pattern_key": approval.get("pattern_key")
        }, ensure_ascii=False)
```

---

## 12. Testing & Development

### Requirements Checking Pattern
```python
def check_terminal_requirements() -> bool:
    """Check if all requirements for the tool are met."""
    try:
        config = _get_env_config()
        env_type = config["env_type"]
        
        if env_type == "local":
            return True
        elif env_type == "docker":
            from tools.environments.docker import find_docker
            docker = find_docker()
            result = subprocess.run([docker, "version"], ...)
            return result.returncode == 0
        # ... more checks
    except Exception:
        return False
```

---

## 13. Reference: Core Tool List

**70+ Built-in Tools** across categories:

**Web & Research:**
- web_search, web_extract, web_crawl
- browser_navigate, browser_click, browser_type, browser_scroll

**Terminal & Code:**
- terminal, process, execute_code, read_file, write_file, patch

**Vision & Media:**
- vision_analyze, image_generate, text_to_speech

**Agent Control:**
- delegate_task, skills_list, skill_view, memory, session_search

**Automation:**
- cronjob, todo, kanban tools

**Messaging:**
- send_message (multi-platform gateway)

---

## 14. Key Security Constraints (for Billit Plugin)

### Requirements Mapping:
1. **No hardcoded secrets** → Use environment variables (BILLIT_API_KEY)
2. **HTTPS only** → Validate all URLs with `is_safe_url()`
3. **Explicit confirmation for financial mutations** → Use approval system pattern
4. **Full test coverage** → Include check_fn for requirements
5. **No production API calls during testing** → Environment-based config
6. **Strict input validation** → Validate workdir-style parameters
7. **Prompt injection resistance** → Redact sensitive text from outputs
8. **Decimal-safe money handling** → Use Python Decimal type

---

## 15. Quick Implementation Checklist for Billit Plugin

- [ ] Define tool schema with all Billit API endpoints
- [ ] Implement authentication via BILLIT_API_KEY env var
- [ ] Add HTTPS URL validation for all API calls
- [ ] Create approval prompts for financial operations (money transfers)
- [ ] Implement error handling with tool_error() pattern
- [ ] Add check_fn() for API key validation
- [ ] Register tools with registry.register()
- [ ] Create test fixtures (mock API responses)
- [ ] Add SSRF protection for any user-provided URLs
- [ ] Implement decimal-safe money operations
- [ ] Add output redaction for API responses
- [ ] Document tool capabilities in schema descriptions

---

## 16. References & Links

| Resource | URL |
|----------|-----|
| Main Docs | https://hermes-agent.nousresearch.com/docs |
| GitHub | https://github.com/NousResearch/hermes-agent |
| Plugin Template | https://github.com/Atemndobs/hermes-plugin-template |
| Skill Factory | https://github.com/Romanescu11/hermes-skill-factory |
| Skills Hub | https://agentskills.io |
| Discord | https://discord.gg/NousResearch |
| LLM-friendly Docs | https://hermes-agent.nousresearch.com/docs/llms.txt |

---

## Notes for Billit Plugin Development

1. **Tool Discovery:** Hermes auto-discovers tools from registration, no special config needed
2. **Multiple Backends:** Design for local development + cloud API (modal/docker) support
3. **Approval Flow:** Money operations should trigger approval prompts, not auto-approve
4. **Error Messages:** Always include helpful context (API error code, retry advice)
5. **Monitoring:** Use process_registry for long-running API calls
6. **Rate Limiting:** Consider implementing exponential backoff for API calls
7. **Configuration:** Store API endpoint, keys, and feature flags in ~/.hermes/config.yaml

