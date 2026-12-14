"""Single-responsibility agent nodes for the Param Kisan cooking series pipeline.

All LLM calls use the OpenAI-compatible SDK so they work out of the box with
local open-source models via Ollama (http://localhost:11434/v1), vLLM, LM Studio,
or any OpenAI-compatible provider configured in agents/.env.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path
from typing import Any

from openai import OpenAI

from schemas import PipelineState, QAReport, RecipeSpec
from tools import (
    backup_file,
    encode_image_data_url,
    extract_kitchen_api,
    generate_dish_image,
    read_reference_scene,
    register_scene_assets,
    render_qa_previews,
    run_node_render,
    scan_existing_recipes,
)


def _llm_client() -> OpenAI:
    base_url = os.getenv("LLM_BASE_URL", "http://localhost:11434/v1")
    api_key = os.getenv("LLM_API_KEY", "ollama")
    return OpenAI(base_url=base_url, api_key=api_key)


def _text_model() -> str:
    return os.getenv("LLM_MODEL", "qwen2.5-coder:14b")


def _vision_model() -> str:
    return os.getenv("VISION_MODEL", "qwen2.5vl:7b")


def _extract_json(raw: str) -> dict[str, Any]:
    """Robustly extract a JSON object from an LLM response (fenced or bare)."""
    text = raw.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.S)
    if fence:
        text = fence.group(1)
    else:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            text = text[start : end + 1]
    return json.loads(text)


def _extract_js(raw: str) -> str:
    """Extract JavaScript code from a fenced block or raw output."""
    text = raw.strip()
    fence = re.search(r"```(?:javascript|js)?\s*(.*?)\s*```", text, re.S)
    if fence:
        return fence.group(1).strip() + "\n"
    return text + "\n"


# =============================================================================
#  AGENT 1A: Recipe Scout & Spec Agent
# =============================================================================


def recipe_scout_node(state: PipelineState) -> PipelineState:
    """Inspect existing recipes, choose a new South Indian dish, and output RecipeSpec."""
    repo_root = Path(state["repo_root"])
    region = state.get("region", "South Indian")
    requested_dish = state.get("requested_dish")

    existing, next_scene_id = scan_existing_recipes(repo_root)
    existing_names = [f"{r['scene_id']}: {r['title']}" for r in existing]

    if state.get("dry_run"):
        dish = requested_dish or "Ven Pongal"
        slug = re.sub(r"[^a-z0-9]+", "_", dish.lower()).strip("_")
        spec = RecipeSpec(
            scene_id=next_scene_id,
            slug=slug,
            dish_name=dish,
            title_upper=dish.upper(),
            ready_title=f"{dish.split()[-1].upper()} READY",
            region=region,
            prep_time_label="15 mins",
            serves=2,
            cooking_style="stove",
            serving_vessel="hammered brass bowl",
            intro_tagline="Comforting · 15 mins",
            ingredients=[
                {"name": "Raw Rice", "quantity": "1/2 cup", "icon_kind": "rava"},
                {"name": "Moong Dal", "quantity": "1/4 cup", "icon_kind": "urad"},
                {"name": "Pure Ghee", "quantity": "2 tbsp", "icon_kind": "ghee"},
                {"name": "Cumin & Pepper", "quantity": "1 tsp", "icon_kind": "cumin"},
                {"name": "Cashews", "quantity": "8 whole", "icon_kind": "cashew"},
                {"name": "Curry Leaves", "quantity": "1 sprig", "icon_kind": "leaf"},
            ],
            steps=[
                {"label": "GHEE", "amount": "2 tbsp pure ghee", "duration_sec": 2.4, "action": "pour", "visual_notes": "Golden ghee poured from katori"},
                {"label": "CUMIN & PEPPER", "amount": "1 tsp crushed", "duration_sec": 2.4, "action": "sprinkle", "visual_notes": "Mustard/cumin crackle in hot ghee"},
                {"label": "CASHEWS", "amount": "8 whole", "duration_sec": 2.4, "action": "sprinkle", "visual_notes": "Cashews toast golden"},
                {"label": "GARNISH", "amount": "fresh curry leaves", "duration_sec": 2.4, "action": "garnish", "visual_notes": "Glossy curry leaves on top"},
                {"label": "SERVE", "amount": "hot with coconut chutney", "duration_sec": 4.0, "action": "serve", "visual_notes": "Plated dish with chutney katori"},
            ],
            dish_image_prompt=(
                f"Photorealistic 90-degree straight-down overhead studio food photography of traditional {region} {dish} "
                "served in a centered round hammered brass bowl (filling 74% of frame width) on a clean matte warm oatmeal-ivory "
                "ceramic surface (#E8E0D0), warm daylight from upper-left, no text, no watermarks."
            ),
        )
        return {
            "existing_recipes": existing,
            "recipe_spec": spec.model_dump(),
            "asset_key": f"{spec.slug}_dish",
            "animation_attempt": 0,
        }

    client = _llm_client()
    schema_json = json.dumps(RecipeSpec.model_json_schema(), indent=2)
    dish_instruction = (
        f"Use this exact requested dish: {requested_dish}."
        if requested_dish
        else f"Choose ONE iconic, authentic, visually distinct {region} dish that is NOT in the existing list."
    )

    prompt = f"""You are the Recipe Scout & Culinary Director for Param Kisan Kitchen's top-down cooking animation series.

Existing recipes already built (DO NOT repeat these):
{json.dumps(existing_names, indent=2)}

Next scene ID to assign: {next_scene_id}
{dish_instruction}

Design rules for our video series:
1. Show every ingredient SEPARATELY in sequence (never dump 4 ingredients in one beat).
2. Use short bold ingredient names for step labels (e.g., "PURE GHEE", "CURRY LEAVES", "GARNISH", "SERVE") — avoid robotic group names like "POUR DAIRY".
3. Keep total cooking time between 22 and 27 seconds (intro is 2.4s, serve is 4.2s).
4. Write a strict 90-degree straight-down overhead studio food photography prompt for `dish_image_prompt`:
   - Centered round bowl or molded dish filling 72-76% of the 1:1 square frame width
   - Plain matte warm oatmeal-ivory ceramic background (#E8E0D0)
   - Upper-left natural studio lighting, no text, no spoons in the photo, exact garnishes matching the recipe steps.

Return ONLY valid JSON conforming strictly to this Pydantic JSON schema:
{schema_json}
"""

    resp = client.chat.completions.create(
        model=_text_model(),
        temperature=0.4,
        messages=[
            {"role": "system", "content": "Return ONLY a valid JSON object matching the requested schema."},
            {"role": "user", "content": prompt},
        ],
    )
    raw = resp.choices[0].message.content or "{}"
    data = _extract_json(raw)
    data["scene_id"] = next_scene_id  # enforce deterministic sequential ID
    spec = RecipeSpec.model_validate(data)

    return {
        "existing_recipes": existing,
        "recipe_spec": spec.model_dump(),
        "asset_key": f"{spec.slug}_dish",
        "animation_attempt": 0,
    }


# =============================================================================
#  AGENT 1B: Dish Photographer Agent
# =============================================================================


def dish_photographer_node(state: PipelineState) -> PipelineState:
    """Generate the photorealistic 90-degree overhead dish image using open-source tools."""
    repo_root = Path(state["repo_root"])
    spec = RecipeSpec.model_validate(state["recipe_spec"])

    if state.get("dry_run"):
        out_path = repo_root / "out" / "agent_runs" / spec.scene_id / f"{spec.slug}_dish.jpg"
        generate_dish_image(spec.dish_image_prompt, out_path, provider="mock")
        return {"dish_image_path": str(out_path)}

    out_path = repo_root / "assets" / f"{spec.slug}_dish.jpg"
    generate_dish_image(spec.dish_image_prompt, out_path)
    return {"dish_image_path": str(out_path)}


# =============================================================================
#  AGENT 2: Animation Engineer Agent
# =============================================================================


def animation_engineer_node(state: PipelineState) -> PipelineState:
    """Write engine/scenes/cookNNN.js using the Param Kisan kit, and register assets/scripts."""
    repo_root = Path(state["repo_root"])
    spec = RecipeSpec.model_validate(state["recipe_spec"])
    attempt = int(state.get("animation_attempt", 0)) + 1
    qa_report = state.get("qa_report") or {}

    if state.get("dry_run"):
        dry_scene = repo_root / "out" / "agent_runs" / spec.scene_id / f"{spec.scene_id}_dryrun.js"
        dry_scene.parent.mkdir(parents=True, exist_ok=True)
        dry_scene.write_text(
            f"// Dry-run placeholder scene for {spec.scene_id} ({spec.dish_name})\n",
            encoding="utf-8",
        )
        return {
            "scene_file_path": str(dry_scene),
            "animation_attempt": attempt,
            "animation_notes": "Dry-run mode: skipped modifying engine/scenes, manifest.json, and package.json.",
        }

    kitchen_api = extract_kitchen_api(repo_root)
    ref_code = read_reference_scene(repo_root, "cook004")
    scene_path = repo_root / "engine" / "scenes" / f"{spec.scene_id}.js"
    backup_dir = repo_root / "out" / "agent_runs" / spec.scene_id / "backups"

    feedback_block = ""
    if qa_report and not qa_report.get("passed", True):
        prev_code = scene_path.read_text(encoding="utf-8") if scene_path.exists() else ""
        feedback_block = f"""
=== PREVIOUS ATTEMPT FAILED VISUAL QA (Attempt {attempt}) ===
Issues found:
{json.dumps(qa_report.get('issues', []), indent=2)}

Requested fixes:
{json.dumps(qa_report.get('suggestions', []), indent=2)}

Fix EVERY issue above cleanly in the updated scene code.
Previous code length: {len(prev_code)} chars.
"""

    prompt = f"""You are the Animation Engineer Agent for the Param Kisan Canvas 2D studio.

Write the complete, self-contained JavaScript file `engine/scenes/{spec.scene_id}.js` for:
{json.dumps(spec.model_dump(), indent=2)}

{kitchen_api}

STRICT REQUIREMENTS:
1. Pure deterministic function of time `t`. NEVER use `Math.random()`. Use `E.hash(...)`.
2. Dish-first intro (`0.0` to `2.4s`):
   - Share ONE helper function `drawPlatedDish(t, o)` for BOTH the intro (`0.0..2.4s`) and the final Serve step so the exact same finished dish (`E.IMG.{spec.slug}_dish` inside `E.plateTop`) opens and closes the video.
   - Show `E.cookingHeader({{ title: '{spec.title_upper}', titleAlpha: ... }})` and a short bottom `E.stepBar` tagline (`{spec.intro_tagline}`) that does NOT clip past the right edge.
3. Show each ingredient in its own sequential beat with bold ingredient labels in `E.stepBar` (keep `amount` concise so it never collides with the progress dots on the right).
4. Keep hands and utensils cleanly inside the 1080x1080 frame (kettle `wx <= 865`, katori `wx <= 860`).
5. Register `E.scene = {{ name: '{spec.scene_id}', size: {{ w: 1080, h: 1080 }}, duration: ..., shots: [{{ t0: 0, t1: ..., draw }}] }};`.
6. Do NOT modify `engine/kitchen.js` — only use existing `E.*` primitives and local helpers inside the IIFE.
{feedback_block}

Reference scene (`engine/scenes/cook004.js`) showing our exact studio visual conventions:
```javascript
{ref_code}
```

Output ONLY the complete JavaScript file inside a single ```javascript ... ``` block.
"""

    client = _llm_client()
    resp = client.chat.completions.create(
        model=_text_model(),
        temperature=0.2,
        messages=[
            {"role": "system", "content": "Output ONLY valid, self-contained browser JavaScript for engine/scenes/cookNNN.js."},
            {"role": "user", "content": prompt},
        ],
    )
    js_code = _extract_js(resp.choices[0].message.content or "")

    # Back up manifest & package.json before updating
    backup_file(repo_root / "assets" / "manifest.json", backup_dir)
    backup_file(repo_root / "package.json", backup_dir)

    scene_path.write_text(js_code, encoding="utf-8")

    # Syntax check via Node before leaving this node
    chk = subprocess.run(
        ["node", "--check", str(scene_path)],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
    )
    notes = "Syntax check passed." if chk.returncode == 0 else f"Syntax error: {chk.stderr.strip()}"

    register_scene_assets(
        repo_root=repo_root,
        scene_id=spec.scene_id,
        asset_key=f"{spec.slug}_dish",
        asset_rel_path=f"assets/{spec.slug}_dish.jpg",
    )

    return {
        "scene_file_path": str(scene_path),
        "animation_attempt": attempt,
        "animation_notes": notes,
    }


# =============================================================================
#  AGENT 3A: Visual QA & Critic Agent
# =============================================================================


def visual_qa_node(state: PipelineState) -> PipelineState:
    """Render stills + 12-frame contact sheet via render.mjs and inspect with a Vision LLM."""
    repo_root = Path(state["repo_root"])
    spec = RecipeSpec.model_validate(state["recipe_spec"])
    attempt = int(state.get("animation_attempt", 1))
    preview_dir = repo_root / "out" / "agent_runs" / spec.scene_id / f"qa_attempt_{attempt}"

    if state.get("dry_run"):
        report = QAReport(
            passed=True,
            js_runtime_ok=True,
            regression_ok=True,
            issues=[],
            suggestions=[],
            summary="Dry-run QA skipped headless Chrome & vision LLM; pipeline wiring verified.",
        )
        return {
            "preview_dir": str(preview_dir),
            "qa_report": report.model_dump(),
        }

    total_dur = 2.4 + sum(s.duration_sec for s in spec.steps)
    render_res = render_qa_previews(repo_root, spec.scene_id, preview_dir, duration_sec=total_dur)

    if not render_res.get("ok"):
        report = QAReport(
            passed=False,
            js_runtime_ok=False,
            regression_ok=False,
            issues=[f"render.mjs failed during {render_res.get('stage')}: {render_res.get('log', '')[:600]}"],
            suggestions=["Fix JavaScript runtime or syntax error in engine/scenes/cookNNN.js."],
            summary="Headless Chrome render failed.",
        )
        return {
            "preview_dir": str(preview_dir),
            "qa_report": report.model_dump(),
        }

    # Vision LLM visual inspection on intro.png, serve.png, and preview_sheet.png
    intro_url = encode_image_data_url(render_res["intro_still"])
    serve_url = encode_image_data_url(render_res["serve_still"])
    sheet_url = encode_image_data_url(render_res["sheet"])

    qa_prompt = f"""You are the Visual QA Critic for Param Kisan Kitchen's cooking animation series.
Inspect these 3 images for `{spec.scene_id}` ({spec.dish_name}):
1. Intro still (`intro.png`)
2. Final serve still (`serve.png`)
3. 12-frame contact sheet (`preview_sheet.png`)

Check strictly for:
- Does the intro show the dish title (`{spec.title_upper}`) and the SAME finished plated dish as the final serve shot?
- Is the dish photo cleanly cropped inside the matte stoneware plate with no square edges or harsh seams?
- Is ALL text inside the bottom stepBar cleanly padded (zero clipping or overlapping the right-side progress dots)?
- Are hands, katoris, kettles, and utensils framed naturally inside the 1080x1080 square?
- Are ingredients added cleanly one-by-one without visual glitches or blank frames?

Return ONLY valid JSON matching this schema:
{json.dumps(QAReport.model_json_schema(), indent=2)}
"""

    client = _llm_client()
    try:
        resp = client.chat.completions.create(
            model=_vision_model(),
            temperature=0.1,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": qa_prompt},
                        {"type": "image_url", "image_url": {"url": intro_url}},
                        {"type": "image_url", "image_url": {"url": serve_url}},
                        {"type": "image_url", "image_url": {"url": sheet_url}},
                    ],
                }
            ],
        )
        raw = resp.choices[0].message.content or "{}"
        data = _extract_json(raw)
        data["js_runtime_ok"] = True
        data["regression_ok"] = bool(render_res.get("regression_ok", False))
        report = QAReport.model_validate(data)
    except Exception as exc:
        # Fallback if the configured model doesn't support vision inputs
        report = QAReport(
            passed=bool(render_res.get("regression_ok", False)),
            js_runtime_ok=True,
            regression_ok=bool(render_res.get("regression_ok", False)),
            issues=[f"Vision model check skipped ({exc}); verified JS render & cook002 regression only."],
            suggestions=["Inspect preview_sheet.png manually or set VISION_MODEL to a vision-capable model (e.g. qwen2.5vl:7b)."],
            summary="Render succeeded; vision check skipped due to model capability.",
        )

    return {
        "preview_dir": str(preview_dir),
        "intro_still_path": render_res["intro_still"],
        "serve_still_path": render_res["serve_still"],
        "sheet_path": render_res["sheet"],
        "qa_report": report.model_dump(),
    }


# =============================================================================
#  AGENT 3B: Social Copywriter & Publisher Agent
# =============================================================================


def caption_publisher_node(state: PipelineState) -> PipelineState:
    """Generate the Param Kisan Instagram caption and save the complete release bundle."""
    repo_root = Path(state["repo_root"])
    spec = RecipeSpec.model_validate(state["recipe_spec"])
    qa_report = state.get("qa_report") or {}

    bundle_dir = repo_root / "out" / "agent_runs" / spec.scene_id
    bundle_dir.mkdir(parents=True, exist_ok=True)

    if state.get("dry_run"):
        ing_lines = "\n".join(f"• {i.name} — {i.quantity}" for i in spec.ingredients)
        caption = (
            f"Wholesome, aromatic {spec.dish_name} in {spec.prep_time_label} 🥣✨\n\n"
            f"⏱️ Time: {spec.prep_time_label} | 🍽️ Serves: {spec.serves}\n\n"
            f"📝 INGREDIENTS:\n{ing_lines}\n\n"
            f"#ParamKisan #ParamKisanKitchen #{spec.dish_name.replace(' ', '')} #SouthIndianFood"
        )
    else:
        prompt = f"""You are the Social Copywriter for Param Kisan Kitchen.
Write an engaging, warm, ready-to-paste Instagram caption for this recipe:
{json.dumps(spec.model_dump(), indent=2)}

Format:
- Short appetizing 1-line hook with 1-2 emojis
- 2-sentence warm description matching Param Kisan Kitchen's wholesome traditional tone
- Time & Serves line
- Exact bulleted INGREDIENTS list with quantities from the spec
- Short numbered QUICK STEPS matching the video beats
- Call-to-action to save the post
- 10-12 relevant hashtags starting with #ParamKisan #ParamKisanKitchen
"""
        client = _llm_client()
        resp = client.chat.completions.create(
            model=_text_model(),
            temperature=0.6,
            messages=[
                {"role": "system", "content": "Write clean, ready-to-paste Instagram captions."},
                {"role": "user", "content": prompt},
            ],
        )
        caption = (resp.choices[0].message.content or "").strip()

    (bundle_dir / "recipe_spec.json").write_text(
        json.dumps(spec.model_dump(), indent=2), encoding="utf-8"
    )
    (bundle_dir / "qa_report.json").write_text(
        json.dumps(qa_report, indent=2), encoding="utf-8"
    )
    (bundle_dir / "instagram_caption.txt").write_text(caption + "\n", encoding="utf-8")

    mp4_path = None
    if state.get("render_mp4") and not state.get("dry_run"):
        out_mp4 = repo_root / "out" / f"{spec.scene_id}.mp4"
        rc, _ = run_node_render(
            repo_root,
            [f"--scene={spec.scene_id}", "--clip", "--fps=30", f"--out={out_mp4}"],
            timeout_sec=3600,
        )
        if rc == 0:
            mp4_path = str(out_mp4)

    return {
        "instagram_caption": caption,
        "bundle_dir": str(bundle_dir),
        "mp4_path": mp4_path,
    }
