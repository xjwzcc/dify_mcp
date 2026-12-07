"""Migrate a hotel draft's components while preserving connections and saved settings."""

from copy import deepcopy
import json
import os
from pathlib import Path
import sys
from uuid import UUID

import httpx

from canvas_layout import canvas_edge


LEGACY_POSITIONS = {
    "ChatInput": (0, 515),
    "VoiceCareHotelRouter": (345, 460),
    "VoiceCareHotelKnowledge": (715, 0),
    "VoiceCareHotelBooking": (715, 185),
    "VoiceCareHotelFeedback": (715, 370),
    "VoiceCareHotelNearby": (715, 555),
    "VoiceCareWeather": (715, 740),
    "VoiceCareHotelClock": (715, 925),
    "VoiceCareHotelGeneral": (715, 1110),
    "VoiceCareHotelReply": (1105, 435),
    "ChatOutput": (1495, 515),
}


def replacement_type(legacy_type):
    if legacy_type == "VoiceCareHotelReply":
        return "VoiceCareHotelPromptReply"
    if legacy_type == "VoiceCareWeather":
        return "VoiceCareEditableHotelWeather"
    return legacy_type.replace("VoiceCareHotel", "VoiceCareEditableHotel", 1)


def upgrade_settings(graph, blueprint):
    result = deepcopy(graph)
    types = {node["data"]["type"] for node in result["nodes"]}
    if not {"VoiceCareHotelRouter", "VoiceCareHotelReply"} <= types:
        raise ValueError("没有找到预期的酒店草稿路由和汇总节点。")
    templates = {node["data"]["type"]: node for node in blueprint["data"]["nodes"]}
    default_layout = len(result["nodes"]) == len(LEGACY_POSITIONS) and all(
        tuple(node["position"][axis] for axis in ("x", "y")) == LEGACY_POSITIONS.get(node["data"]["type"])
        for node in result["nodes"]
    )

    updated_types = {}
    for node in result["nodes"]:
        data = node["data"]
        before = data["type"]
        if before not in LEGACY_POSITIONS:
            continue
        updated = templates[replacement_type(before)]
        if default_layout:
            node["position"] = updated["position"]
        if before in {"ChatInput", "ChatOutput"}:
            continue
        old_fields = data["node"]["template"]
        detail = deepcopy(updated["data"]["node"])
        for name, field in detail["template"].items():
            if name in {"code", "_type"} or not isinstance(field, dict) or name not in old_fields:
                continue
            for key in ("value", "load_from_db", "show"):
                if key in old_fields[name]:
                    field[key] = old_fields[name][key]
        # Replace legacy wording with the profile placeholder if the user kept the stock greeting.
        if before == "VoiceCareHotelGeneral":
            greeting = detail["template"]["greeting"]
            original = templates["VoiceCareEditableHotelGeneral"]["data"]["node"]["template"]["greeting"]["value"]
            if greeting.get("value") == original.replace("{{hotel}}", "南京老门东金陵文璟酒店"):
                greeting["value"] = original
        for key in ("display_name", "description"):
            if key in data["node"]:
                detail[key] = data["node"][key]
        data.update(type=updated["data"]["type"], node=detail)
        # React Flow stores measured dimensions that need to be recalculated after adding fields.
        for key in ("height", "width", "measured"):
            node.pop(key, None)
        updated_types[node["id"]] = data["type"]

    for index, edge in enumerate(result["edges"]):
        if edge["source"] in updated_types:
            edge["data"]["sourceHandle"]["dataType"] = updated_types[edge["source"]]
            result["edges"][index] = canvas_edge(edge)
    if default_layout:
        result["viewport"] = {"x": 40, "y": 35, "zoom": 0.5}
    return result


def update_draft(flow_id, blueprint):
    flow_id = UUID(flow_id)
    api_key = sys.stdin.readline().strip()
    if not api_key:
        raise SystemExit("缺少工作区 API 密钥。")
    path = f"/flows/{flow_id}"
    with httpx.Client(base_url="http://127.0.0.1:7860/api/v1", headers={"x-api-key": api_key}, timeout=30) as client:
        draft = client.get(path).raise_for_status().json()
        if draft["locked"] or not draft.get("version_token"):
            raise SystemExit("仅升级可编辑并带版本的草稿。")
        kinds = {node["data"]["type"] for node in draft["data"]["nodes"]}
        if "VoiceCareEditableHotelRouter" in kinds and "VoiceCareHotelRouter" not in kinds:
            print(f"Hotel draft {flow_id} already uses editable settings.")
            return
        upgraded = upgrade_settings(draft["data"], blueprint)
        backup_path = Path(f"/app/data/voicecare-before-editable-hotel-{flow_id}.json")
        try:
            with os.fdopen(os.open(backup_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as backup:
                json.dump(draft, backup, ensure_ascii=False)
        except FileExistsError:
            pass
        response = client.patch(path, headers={"If-Match": draft["version_token"]}, json={"data": upgraded})
        response.raise_for_status()
        print(f"Hotel draft {flow_id}: {len(upgraded['nodes'])} nodes, {len(upgraded['edges'])} edges.")


if __name__ == "__main__":
    if len(sys.argv) not in {2, 3}:
        raise SystemExit("用法：upgrade_hotel_settings.py BLUEPRINT [FLOW_ID]")
    blueprint = json.loads(Path(sys.argv[1]).read_text())
    if len(sys.argv) == 3:
        update_draft(sys.argv[2], blueprint)
    else:
        draft = json.load(sys.stdin)
        json.dump(upgrade_settings(draft["data"], blueprint), sys.stdout, ensure_ascii=False)
