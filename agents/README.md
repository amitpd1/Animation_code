# Param Kisan Agentic Cooking Video System (`agents/`)

An open-source, LangGraph-based multi-agent system built **alongside** the existing Param Kisan Canvas 2D studio without modifying any existing engine or scene files.

## Architecture (5 Specialized Agents + Self-Correction Loop)

```mermaid
flowchart TD
    A["1a. Recipe Scout & Spec Agent\nScans engine/scenes/cook*.js\nPicks new South Indian dish + RecipeSpec JSON"]
    B["1b. Dish Photographer Agent\nGenerates 90° overhead dish photo\n(FLUX.1-schnell / ComfyUI / Diffusers)"]
    C["2. Animation Engineer Agent\nWrites engine/scenes/cookNNN.js\nUpdates manifest.json & package.json"]
    D["3a. Visual QA & Critic Agent\nRuns render.mjs stills + 12-frame sheet\nVision LLM checks crop, text & cook002 regression"]
    E["3b. Copywriter & Publisher Agent\nWrites Instagram caption + release bundle\nOptional --render-mp4 encode"]

    A --> B --> C --> D
    D -- "FAIL (retries left)" --> C
    D -- "PASS" --> E
```

## Setup (100% Open-Source Stack)

1. **Install Python dependencies** (inside a venv recommended):
   ```powershell
   python -m venv agents\.venv
   agents\.venv\Scripts\Activate.ps1
   pip install -r agents\requirements.txt
   ```
2. **Configure open-source models**:
   ```powershell
   Copy-Item agents\.env.example agents\.env
   ```
   - **Local Ollama** (recommended free & local):
     ```powershell
     ollama pull qwen2.5-coder:14b
     ollama pull qwen2.5vl:7b
     ```
   - **Open-source Image Generation** (pick one in `agents/.env`):
     - `IMAGE_PROVIDER=huggingface` (uses `black-forest-labs/FLUX.1-schnell` via HF Inference API with `HF_TOKEN`)
     - `IMAGE_PROVIDER=comfyui` (connects to local ComfyUI at `http://127.0.0.1:8188`)
     - `IMAGE_PROVIDER=diffusers` (runs local HuggingFace Diffusers `FLUX.1-schnell` on your GPU)
     - `IMAGE_PROVIDER=pollinations` (zero-key Flux endpoint for quick prototyping)

## Usage

```powershell
# 1. Offline dry-run (verifies recipe scanner, schemas & bundle output without touching engine/scenes/)
python agents/run.py --dry-run

# 2. Auto-pick a new South Indian dish, generate image + animation + QA + caption
python agents/run.py --region "South Indian"

# 3. Specify an exact dish and up to 2 visual QA self-correction retries
python agents/run.py --dish "Ven Pongal" --max-retries 2

# 4. Also trigger the full 30fps MP4 encode after QA passes (~25 min)
python agents/run.py --dish "Ven Pongal" --render-mp4
```

## Outputs
Every run writes a clean release bundle under `out/agent_runs/<scene_id>/`:
- `recipe_spec.json` — structured dish spec, ingredients & beat timings
- `qa_attempt_N/` — `intro.png`, `serve.png`, `preview_sheet.png`, and `regression_cook002.png`
- `qa_report.json` — Visual QA pass/fail report & suggestions
- `instagram_caption.txt` — ready-to-paste Instagram caption & hashtags
- `backups/` — automatic backups of `assets/manifest.json` and `package.json` before edits
