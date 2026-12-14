#!/usr/bin/env python3
"""CLI entrypoint for the Param Kisan multi-agent cooking video pipeline.

Examples:
  python agents/run.py --dry-run
  python agents/run.py --region "South Indian"
  python agents/run.py --dish "Ven Pongal" --max-retries 2
  python agents/run.py --dish "Filter Coffee" --render-mp4
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from dotenv import load_dotenv

AGENTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = AGENTS_DIR.parent
if str(AGENTS_DIR) not in sys.path:
    sys.path.insert(0, str(AGENTS_DIR))


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Param Kisan Agentic Cooking Video Pipeline")
    p.add_argument("--region", default="South Indian", help="Cuisine/region to pick a new recipe from")
    p.add_argument("--dish", default=None, help="Optional explicit dish name (skips random selection)")
    p.add_argument("--max-retries", type=int, default=2, help="Max Visual QA -> Animator revision loops")
    p.add_argument("--render-mp4", action="store_true", help="Also run full 30fps MP4 encode after QA passes")
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Offline smoke test using mock dish image and placeholder scene inside out/agent_runs/",
    )
    return p.parse_args()


def main() -> int:
    load_dotenv(AGENTS_DIR / ".env")
    args = parse_args()

    from graph import build_cooking_graph

    app = build_cooking_graph()
    initial_state = {
        "repo_root": str(REPO_ROOT),
        "region": args.region,
        "requested_dish": args.dish,
        "max_retries": args.max_retries,
        "dry_run": args.dry_run,
        "render_mp4": args.render_mp4,
    }

    print("=== Param Kisan Cooking Agentic Pipeline ===")
    result = app.invoke(initial_state)

    spec = result.get("recipe_spec") or {}
    qa = result.get("qa_report") or {}
    scene_id = spec.get("scene_id", "unknown")

    print(f"\nExisting recipes scanned : {len(result.get('existing_recipes', []))}")
    print(f"Chosen new dish          : {spec.get('dish_name')} ({scene_id})")
    print(f"Dish image               : {result.get('dish_image_path')}")
    print(f"Scene file               : {result.get('scene_file_path')}")
    print(f"QA attempts              : {result.get('animation_attempt')}")
    print(f"QA passed                : {qa.get('passed')} — {qa.get('summary')}")
    print(f"Release bundle           : {result.get('bundle_dir')}")
    if result.get("mp4_path"):
        print(f"Rendered MP4             : {result.get('mp4_path')}")
    else:
        print(f"Next step (render MP4)   : npm run clip:{scene_id}")

    print("\n--- Instagram Caption ---\n")
    print(result.get("instagram_caption", ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
