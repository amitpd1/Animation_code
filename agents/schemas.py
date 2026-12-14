"""Pydantic schemas and LangGraph state definition for the Param Kisan cooking pipeline."""

from __future__ import annotations

from typing import Literal, Optional, TypedDict
from pydantic import BaseModel, Field


class IngredientItem(BaseModel):
    name: str = Field(description="Human-readable ingredient name, e.g. 'Ragi Flour'")
    quantity: str = Field(description="Exact measurement, e.g. '1/2 cup'")
    icon_kind: str = Field(
        default="grains",
        description="Closest icon kind in kitchen.js E.ingredient or custom fallback",
    )


class StepBeat(BaseModel):
    label: str = Field(description="Short bold step bar label, e.g. 'MUSTARD SEEDS', 'GARNISH', 'SERVE'")
    amount: str = Field(description="Short subtitle shown beside the dot, e.g. '1 tsp' or 'fresh curry leaves'")
    duration_sec: float = Field(ge=1.0, le=8.0, description="Duration of this beat in seconds")
    action: str = Field(description="Visual animation action: pour, sprinkle, stir, whisk, simmer, ferment, garnish, serve")
    visual_notes: str = Field(description="Colors, hand pose, vessel contents, or particles to render")


class RecipeSpec(BaseModel):
    scene_id: str = Field(description="Next sequential scene id, e.g. 'cook005'")
    slug: str = Field(description="Lowercase snake_case slug, e.g. 'pongal' or 'rasam'")
    dish_name: str = Field(description="Display title in Title Case, e.g. 'Ven Pongal'")
    title_upper: str = Field(description="Short uppercase header pill text, e.g. 'VEN PONGAL'")
    ready_title: str = Field(description="Celebratory end header, e.g. 'PONGAL READY'")
    region: str = Field(default="South Indian")
    prep_time_label: str = Field(description="e.g. '15 mins' or '5 mins · No-cook'")
    serves: int = Field(default=2, ge=1, le=8)
    cooking_style: Literal["stove", "no-cook", "stove-then-clay"] = Field(
        description="Determines whether to show induction burner + kadhai, brass bowl, or clay pot"
    )
    serving_vessel: str = Field(
        description="Vessel placed inside matte oatmeal stoneware plate, e.g. 'hammered brass bowl', 'terracotta bowl', or 'katori-molded dome'"
    )
    intro_tagline: str = Field(description="Short bottom pill tagline for dish-first intro, <= 28 chars")
    ingredients: list[IngredientItem] = Field(min_length=4, max_length=12)
    steps: list[StepBeat] = Field(min_length=4, max_length=12)
    dish_image_prompt: str = Field(
        description="Detailed 90-degree straight-down overhead studio food photo prompt matching the ingredients and serving vessel"
    )


class QAReport(BaseModel):
    passed: bool = Field(description="True only if all visuals, text margins, crop, and JS execution pass")
    js_runtime_ok: bool = Field(default=False)
    regression_ok: bool = Field(default=False)
    issues: list[str] = Field(default_factory=list, description="Specific visual or code issues to fix")
    suggestions: list[str] = Field(default_factory=list, description="Concrete actionable edits for the Animation Engineer")
    summary: str = Field(default="")


class PipelineState(TypedDict, total=False):
    # Inputs
    repo_root: str
    region: str
    requested_dish: Optional[str]
    max_retries: int
    dry_run: bool
    render_mp4: bool

    # Agent 1 outputs
    existing_recipes: list[dict]
    recipe_spec: dict
    dish_image_path: str
    asset_key: str

    # Agent 2 outputs
    scene_file_path: str
    animation_attempt: int
    animation_notes: str

    # Agent 3 (Visual QA) outputs
    preview_dir: str
    intro_still_path: str
    serve_still_path: str
    sheet_path: str
    qa_report: dict

    # Agent 4 (Publisher / Copywriter) outputs
    instagram_caption: str
    bundle_dir: str
    mp4_path: Optional[str]
    error: Optional[str]
