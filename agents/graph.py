"""LangGraph StateGraph wiring for the Param Kisan cooking series agentic pipeline."""

from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from nodes import (
    animation_engineer_node,
    caption_publisher_node,
    dish_photographer_node,
    recipe_scout_node,
    visual_qa_node,
)
from schemas import PipelineState


def _route_after_qa(state: PipelineState) -> str:
    qa = state.get("qa_report") or {}
    passed = bool(qa.get("passed", False))
    attempt = int(state.get("animation_attempt", 1))
    max_retries = int(state.get("max_retries", 2))

    if passed:
        return "caption_publisher"
    if attempt <= max_retries:
        return "animation_engineer"
    # Exceeded retries: still emit bundle + QA report for human review
    return "caption_publisher"


def build_cooking_graph():
    """Compile and return the cyclic LangGraph multi-agent cooking workflow."""
    graph = StateGraph(PipelineState)

    graph.add_node("recipe_scout", recipe_scout_node)
    graph.add_node("dish_photographer", dish_photographer_node)
    graph.add_node("animation_engineer", animation_engineer_node)
    graph.add_node("visual_qa", visual_qa_node)
    graph.add_node("caption_publisher", caption_publisher_node)

    graph.add_edge(START, "recipe_scout")
    graph.add_edge("recipe_scout", "dish_photographer")
    graph.add_edge("dish_photographer", "animation_engineer")
    graph.add_edge("animation_engineer", "visual_qa")
    graph.add_conditional_edges(
        "visual_qa",
        _route_after_qa,
        {
            "animation_engineer": "animation_engineer",
            "caption_publisher": "caption_publisher",
        },
    )
    graph.add_edge("caption_publisher", END)

    return graph.compile()
