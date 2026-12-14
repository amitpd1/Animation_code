"""Deterministic local tools used by the cooking pipeline agents.

These tools read the existing Param Kisan studio repository, invoke render.mjs
for headless Chrome verification, and connect to open-source image generators
without modifying the existing engine architecture.
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import requests
from PIL import Image, ImageDraw


def scan_existing_recipes(repo_root: str | Path) -> tuple[list[dict[str, Any]], str]:
    """Scan engine/scenes/cook*.js and return (existing_recipes, next_scene_id)."""
    scenes_dir = Path(repo_root) / "engine" / "scenes"
    existing: list[dict[str, Any]] = []
    max_num = 0

    for path in sorted(scenes_dir.glob("cook*.js")):
        m = re.match(r"cook(\d+)\.js$", path.name)
        if not m:
            continue
        num = int(m.group(1))
        max_num = max(max_num, num)
        text = path.read_text(encoding="utf-8", errors="replace")

        # Extract header comment title or cookingHeader title
        comment_m = re.search(r'scenes/cook\d+\.js\s+[—-]\s+"([^"]+)"', text)
        title_m = re.search(r"title:\s*'([^']+)'", text)
        dish_title = (
            title_m.group(1)
            if title_m
            else (comment_m.group(1) if comment_m else path.stem)
        )
        existing.append(
            {
                "scene_id": path.stem,
                "file": str(path.relative_to(repo_root)).replace("\\", "/"),
                "title": dish_title,
                "summary": comment_m.group(1) if comment_m else dish_title,
            }
        )

    next_scene_id = f"cook{max_num + 1:03d}"
    return existing, next_scene_id


def extract_kitchen_api(repo_root: str | Path) -> str:
    """Return a concise reference of available E.* functions and kinds in engine/kitchen.js."""
    kitchen_path = Path(repo_root) / "engine" / "kitchen.js"
    text = kitchen_path.read_text(encoding="utf-8", errors="replace")

    exports = sorted(set(re.findall(r"E\.([a-zA-Z0-9_]+)\s*=\s*function", text)))
    ingredient_kinds = sorted(set(re.findall(r"case\s+'([a-zA-Z0-9_]+)':", text)))
    rain_kinds = sorted(set(re.findall(r"kind\s*===\s*'([a-zA-Z0-9_]+)'", text)))

    return (
        "Available kitchen.js primitives:\n"
        f"- Functions: {', '.join('E.' + f for f in exports)}\n"
        f"- E.ingredient kinds: {', '.join(ingredient_kinds)}\n"
        f"- E.spiceRain kinds: {', '.join(rain_kinds)}\n"
        "- Canvas size: 1080x1080, CX=540, CY=508, R=298, IR=R*0.868, PR=304, BAR_Y=928, HS=104.\n"
        "- Must be a pure deterministic function of time t (use E.hash, NEVER Math.random()).\n"
    )


def read_reference_scene(repo_root: str | Path, scene_id: str = "cook004") -> str:
    """Read an existing reference scene (default cook004) as a style template."""
    ref_path = Path(repo_root) / "engine" / "scenes" / f"{scene_id}.js"
    if not ref_path.exists():
        ref_path = Path(repo_root) / "engine" / "scenes" / "cook003.js"
    return ref_path.read_text(encoding="utf-8", errors="replace")


def generate_dish_image(
    prompt: str,
    output_path: str | Path,
    provider: str | None = None,
) -> Path:
    """Generate a 1:1 overhead dish image using open-source tools.

    Supported IMAGE_PROVIDER values:
      - 'huggingface': HuggingFace Inference API with open-weights FLUX.1-schnell
      - 'comfyui': Local ComfyUI server (http://127.0.0.1:8188)
      - 'diffusers': Local HuggingFace Diffusers pipeline (FLUX.1-schnell / SDXL)
      - 'pollinations': Free Flux endpoint (no key required)
      - 'mock': Generates a clean placeholder JPEG for offline dry-run testing
    """
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    prov = (provider or os.getenv("IMAGE_PROVIDER", "huggingface")).strip().lower()

    if prov == "mock":
        img = Image.new("RGB", (1024, 1024), (232, 224, 208))
        draw = ImageDraw.Draw(img)
        draw.ellipse((140, 140, 884, 884), fill=(175, 118, 72), outline=(120, 74, 38), width=16)
        draw.ellipse((190, 190, 834, 834), fill=(238, 220, 178))
        img.save(out, format="JPEG", quality=92)
        return out

    if prov == "huggingface":
        token = os.getenv("HF_TOKEN", "").strip()
        model = os.getenv("HF_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell")
        if not token:
            raise RuntimeError(
                "HF_TOKEN is not set. Set HF_TOKEN in agents/.env or switch IMAGE_PROVIDER to 'comfyui', 'diffusers', or 'pollinations'."
            )
        url = f"https://router.huggingface.co/hf-inference/models/{model}"
        resp = requests.post(
            url,
            headers={"Authorization": f"Bearer {token}", "Accept": "image/jpeg"},
            json={"inputs": prompt, "parameters": {"width": 1024, "height": 1024}},
            timeout=180,
        )
        resp.raise_for_status()
        out.write_bytes(resp.content)
        return out

    if prov == "pollinations":
        model = os.getenv("POLLINATIONS_MODEL", "flux")
        url = (
            f"https://image.pollinations.ai/prompt/{quote(prompt)}"
            f"?width=1024&height=1024&model={model}&nologo=true"
        )
        resp = requests.get(url, timeout=180)
        resp.raise_for_status()
        out.write_bytes(resp.content)
        return out

    if prov == "diffusers":
        import torch  # type: ignore
        from diffusers import AutoPipelineForText2Image  # type: ignore

        model = os.getenv("DIFFUSERS_MODEL", "black-forest-labs/FLUX.1-schnell")
        dtype = torch.bfloat16 if torch.cuda.is_available() else torch.float32
        pipe = AutoPipelineForText2Image.from_pretrained(model, torch_dtype=dtype)
        if torch.cuda.is_available():
            pipe = pipe.to("cuda")
        image = pipe(
            prompt=prompt,
            width=1024,
            height=1024,
            num_inference_steps=4,
            guidance_scale=0.0,
        ).images[0]
        image.save(out, format="JPEG", quality=94)
        return out

    if prov == "comfyui":
        base_url = os.getenv("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
        workflow_file = os.getenv("COMFYUI_WORKFLOW_JSON", "")
        if not workflow_file or not Path(workflow_file).exists():
            raise RuntimeError(
                "For IMAGE_PROVIDER=comfyui, set COMFYUI_WORKFLOW_JSON to an exported API workflow JSON containing '__PROMPT__' placeholder."
            )
        wf_text = Path(workflow_file).read_text(encoding="utf-8").replace("__PROMPT__", json.dumps(prompt)[1:-1])
        res = requests.post(f"{base_url}/prompt", json={"prompt": json.loads(wf_text)}, timeout=30)
        res.raise_for_status()
        prompt_id = res.json()["prompt_id"]

        for _ in range(120):
            hist = requests.get(f"{base_url}/history/{prompt_id}", timeout=15).json()
            if prompt_id in hist:
                outputs = hist[prompt_id].get("outputs", {})
                for node_out in outputs.values():
                    images = node_out.get("images")
                    if images:
                        info = images[0]
                        img_resp = requests.get(
                            f"{base_url}/view",
                            params={
                                "filename": info["filename"],
                                "subfolder": info.get("subfolder", ""),
                                "type": info.get("type", "output"),
                            },
                            timeout=60,
                        )
                        img_resp.raise_for_status()
                        out.write_bytes(img_resp.content)
                        return out
            time.sleep(2)
        raise TimeoutError("ComfyUI image generation timed out.")

    raise ValueError(f"Unsupported IMAGE_PROVIDER: {prov}")


def register_scene_assets(
    repo_root: str | Path,
    scene_id: str,
    asset_key: str,
    asset_rel_path: str,
) -> None:
    """Idempotently register the new dish image in assets/manifest.json and scripts in package.json."""
    root = Path(repo_root)

    manifest_path = root / "assets" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest[asset_key] = asset_rel_path.replace("\\", "/")
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    pkg_path = root / "package.json"
    pkg = json.loads(pkg_path.read_text(encoding="utf-8"))
    scripts = pkg.setdefault("scripts", {})
    scripts[f"sheet:{scene_id}"] = f"node render.mjs --scene={scene_id} --sheet --cols=4 --out=out/{scene_id}_sheet.png"
    scripts[f"clip:{scene_id}"] = f"node render.mjs --scene={scene_id} --clip --fps=30 --out=out/{scene_id}.mp4"
    scripts[f"build:{scene_id}"] = f"node render.mjs --scene={scene_id} --clip --fps=30 --out=out/{scene_id}.mp4"
    pkg_path.write_text(json.dumps(pkg, indent=2) + "\n", encoding="utf-8")


def run_node_render(repo_root: str | Path, args: list[str], timeout_sec: int = 180) -> tuple[int, str]:
    """Invoke the existing render.mjs script without altering it."""
    cmd = ["node", "render.mjs", *args]
    proc = subprocess.run(
        cmd,
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        timeout=timeout_sec,
    )
    output = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode, output.strip()


def render_qa_previews(
    repo_root: str | Path,
    scene_id: str,
    preview_dir: str | Path,
    duration_sec: float = 25.0,
) -> dict[str, Any]:
    """Render intro still, serve still, 12-frame contact sheet, and cook002 regression still."""
    out_dir = Path(preview_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    intro_out = out_dir / "intro.png"
    serve_t = max(2.5, round(duration_sec - 1.2, 2))
    serve_out = out_dir / "serve.png"
    sheet_out = out_dir / "preview_sheet.png"
    reg_out = out_dir / "regression_cook002.png"

    times = [round(1.0 + i * ((duration_sec - 2.2) / 11.0), 2) for i in range(12)]
    times_arg = ",".join(str(t) for t in times)

    rc_intro, log_intro = run_node_render(
        repo_root, [f"--scene={scene_id}", "--still=1.0", f"--out={intro_out}"]
    )
    if rc_intro != 0:
        return {"ok": False, "stage": "intro_still", "log": log_intro}

    rc_serve, log_serve = run_node_render(
        repo_root, [f"--scene={scene_id}", f"--still={serve_t}", f"--out={serve_out}"]
    )
    if rc_serve != 0:
        return {"ok": False, "stage": "serve_still", "log": log_serve}

    rc_sheet, log_sheet = run_node_render(
        repo_root,
        [
            f"--scene={scene_id}",
            f"--sheet={times_arg}",
            "--cols=4",
            "--thumb=420",
            f"--out={sheet_out}",
        ],
    )
    if rc_sheet != 0:
        return {"ok": False, "stage": "contact_sheet", "log": log_sheet}

    rc_reg, log_reg = run_node_render(
        repo_root, ["--scene=cook002", "--still=24.5", f"--out={reg_out}"]
    )

    return {
        "ok": True,
        "regression_ok": rc_reg == 0,
        "regression_log": log_reg,
        "intro_still": str(intro_out),
        "serve_still": str(serve_out),
        "sheet": str(sheet_out),
        "logs": "\n".join([log_intro, log_serve, log_sheet]),
    }


def encode_image_data_url(path: str | Path) -> str:
    """Base64-encode a PNG/JPEG image for OpenAI-compatible vision models (e.g. Ollama qwen2.5vl)."""
    p = Path(path)
    mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def backup_file(path: str | Path, backup_dir: str | Path) -> Path | None:
    src = Path(path)
    if not src.exists():
        return None
    dst_dir = Path(backup_dir)
    dst_dir.mkdir(parents=True, exist_ok=True)
    dst = dst_dir / src.name
    shutil.copy2(src, dst)
    return dst
