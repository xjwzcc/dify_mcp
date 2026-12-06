"""Install the branched VoiceCare graph in the existing publishable Studio draft."""

import json
import os

import httpx
from lfx.components.input_output import ChatInput, ChatOutput
from lfx.graph import Graph

from stage import CREDENTIAL, validate_faq
from upgrade_agent import RUNTIME_CONFIG, template
from workflow_date import VoiceCareDate
from workflow_map import VoiceCareMap
from workflow_reply import VoiceCareReply
from workflow_router import VoiceCareRouter
from workflow_support import VoiceCareSupport
from workflow_weather import VoiceCareWeather

PREVIOUS_LAYOUT = {"ChatInput", "VoiceCareIntent", "VoiceCareAgent", "ChatOutput"}
POSITIONS = {
    "ChatInput": (0, 345),
    "VoiceCareRouter": (335, 315),
    "VoiceCareWeather": (715, 0),
    "VoiceCareDate": (715, 195),
    "VoiceCareMap": (715, 355),
    "VoiceCareSupport": (715, 560),
    "VoiceCareReply": (1095, 325),
    "ChatOutput": (1435, 345),
}


def handle_id(handle):
    return json.dumps(handle, ensure_ascii=False).replace('"', "œ")


def canvas_edge(edge):
    source = handle_id(edge["data"]["sourceHandle"])
    target = handle_id(edge["data"]["targetHandle"])
    return edge | {
        "id": f"reactflow__edge-{edge['source']}{source}-{edge['target']}{target}".replace(" ", ""),
        "sourceHandle": source, "targetHandle": target, "selected": False,
    }


def upgrade_canvas(graph):
    existing = {node["data"]["type"]: node for node in graph["nodes"]}
    if len(graph["nodes"]) == len(POSITIONS) and set(existing) == set(POSITIONS):
        return None
    if len(graph["nodes"]) != len(PREVIOUS_LAYOUT) or set(existing) != PREVIOUS_LAYOUT:
        raise SystemExit("The live draft has a different layout. Keep it and inspect the changes.")
    kinds = {node["id"]: kind for kind, node in existing.items()}
    if sorted((kinds[e["source"]], kinds[e["target"]]) for e in graph["edges"]) != sorted((
        ("ChatInput", "VoiceCareIntent"), ("VoiceCareIntent", "VoiceCareAgent"), ("VoiceCareAgent", "ChatOutput"),
    )):
        raise SystemExit("The live draft contains custom connections. Keep it and inspect the changes.")

    fields = template(existing["VoiceCareAgent"])
    faq = fields["faq"]["value"]
    validate_faq(json.loads(faq))
    credential = fields["deepseek_api_key"]
    if credential.get("value") and (credential["value"] != CREDENTIAL or not credential.get("load_from_db")):
        raise SystemExit("The draft must use the stored VoiceCare DeepSeek credential.")

    chat = ChatInput(_id=existing["ChatInput"]["id"])
    router = VoiceCareRouter().set(question=chat.message_response)
    weather = VoiceCareWeather().set(request=router.to_weather)
    date = VoiceCareDate().set(request=router.to_date)
    map_query = VoiceCareMap().set(request=router.to_map)
    support = VoiceCareSupport().set(request=router.to_support, faq=faq, tone=fields["tone"]["value"])
    reply = VoiceCareReply().set(weather=weather.answer, date=date.answer, map=map_query.answer, support=support.answer)
    output = ChatOutput(_id=existing["ChatOutput"]["id"]).set(input_value=reply.reply)
    generated = Graph(start=chat, end=output).dump(name="VoiceCare")["data"]
    new_nodes = {node["data"]["type"]: node for node in generated["nodes"]}
    template(new_nodes["VoiceCareSupport"])["deepseek_api_key"].update(
        value=credential.get("value"), load_from_db=bool(credential.get("load_from_db")),
    )
    result_nodes = []
    for kind, (x, y) in POSITIONS.items():
        node = existing[kind] if kind in ("ChatInput", "ChatOutput") else new_nodes[kind]
        data = node["data"] | {"showNode": True}
        result_nodes.append(node | {
            "type": "genericNode", "data": data, "position": {"x": x, "y": y}, "selected": False,
        })
    return graph | {
        "nodes": result_nodes, "edges": [canvas_edge(edge) for edge in generated["edges"]],
        "viewport": {"x": 45, "y": 35, "zoom": 0.67},
    }


def main():
    settings = dict(line.split("=", 1) for line in RUNTIME_CONFIG.read_text().splitlines() if line)
    path = f"/flows/{settings['STUDIO_DRAFT_ID']}"
    with httpx.Client(base_url="http://127.0.0.1:7860/api/v1",
                      headers={"x-api-key": settings["STUDIO_DRAFT_KEY"]}, timeout=20) as client:
        draft = client.get(path).raise_for_status().json()
        if draft["locked"] or not draft.get("version_token"):
            raise SystemExit("Expected a versioned, editable Studio draft.")
        graph = upgrade_canvas(draft["data"])
        if graph is None:
            print("The Studio draft already contains the visual branches.")
            return
        backup_path = RUNTIME_CONFIG.with_name("voicecare-before-workflow-canvas.json")
        try:
            with os.fdopen(os.open(backup_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as backup:
                json.dump(draft, backup, ensure_ascii=False)
        except FileExistsError:
            pass
        client.patch(path, headers={"If-Match": draft["version_token"]}, json={"data": graph}).raise_for_status()
        print(f"Updated Studio draft {draft['id']} with {len(graph['nodes'])} nodes and {len(graph['edges'])} connections.")


if __name__ == "__main__":
    main()
