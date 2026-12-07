"""Upgrade the active hotel draft with a real system Prompt while keeping its wiring."""

from copy import deepcopy
import json
from pathlib import Path
import sys

from canvas_layout import canvas_edge

OLD = "VoiceCareEditableHotelReply"
NEW = "VoiceCareHotelPromptReply"


def upgrade_prompt(graph, blueprint):
    graph = deepcopy(graph)
    replacement = next(node for node in blueprint["data"]["nodes"] if node["data"]["type"] == NEW)
    previous = [node for node in graph["nodes"] if node["data"]["type"] == OLD]
    if not previous and any(node["data"]["type"] == NEW for node in graph["nodes"]):
        return graph
    if len(previous) != 1:
        raise ValueError("The hotel draft must contain one reply node.")
    node = previous[0]
    detail = deepcopy(replacement["data"]["node"])
    for field in ("reply_text", "no_reply", "store_context"):
        detail["template"][field]["value"] = node["data"]["node"]["template"][field]["value"]
    node["data"].update(type=NEW, node=detail)
    for field in ("height", "width", "measured"):
        node.pop(field, None)
    for index, edge in enumerate(graph["edges"]):
        if edge["source"] == node["id"]:
            edge["data"]["sourceHandle"]["dataType"] = NEW
            graph["edges"][index] = canvas_edge(edge)
    return graph


if __name__ == "__main__":
    draft = json.load(sys.stdin)
    blueprint = json.loads(Path(sys.argv[1]).read_text())
    json.dump(upgrade_prompt(draft["data"], blueprint), sys.stdout, ensure_ascii=False)
