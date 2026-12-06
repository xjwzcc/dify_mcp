"""Replace the FAQ-only Studio draft with the intent-routing graph in place."""

import json
import os
from pathlib import Path

import httpx
from lfx.components.input_output import ChatInput, ChatOutput
from lfx.graph import Graph

from agent_component import VoiceCareAgent
from intent_component import VoiceCareIntent
from stage import CREDENTIAL, validate_faq

RUNTIME_CONFIG = Path("/app/data/voicecare-studio.env")
DRAFT_BACKUP = Path("/app/data/voicecare-before-intents.json")
LEGACY_CHAIN = [("ChatInput", "VoiceCareFAQ"), ("VoiceCareFAQ", "ChatOutput")]


def template(node):
    return node["data"]["node"]["template"]


def upgrade(graph):
    nodes = {node["data"]["type"]: node for node in graph["nodes"]}
    if set(nodes) == {"ChatInput", "ChatOutput", "VoiceCareIntent", "VoiceCareAgent"}:
        return None
    if len(graph["nodes"]) != 3 or set(nodes) != {"ChatInput", "ChatOutput", "VoiceCareFAQ"}:
        raise SystemExit("The online draft layout changed. Inspect it before replacing any nodes.")

    node_types = {node["id"]: kind for kind, node in nodes.items()}
    links = [(node_types[edge["source"]], node_types[edge["target"]]) for edge in graph["edges"]]
    if sorted(links) != sorted(LEGACY_CHAIN):
        raise SystemExit("The online draft connections changed. Inspect them before migration.")

    faq_fields = template(nodes["VoiceCareFAQ"])
    faq_text = faq_fields["faq"]["value"]
    validate_faq(json.loads(faq_text))
    credential = faq_fields["deepseek_api_key"]
    if credential.get("value") and (credential["value"] != CREDENTIAL or not credential.get("load_from_db")):
        raise SystemExit("Use the existing named DeepSeek credential before migrating this draft.")

    chat = ChatInput(_id=nodes["ChatInput"]["id"])
    intent = VoiceCareIntent().set(question=chat.message_response)
    agent = VoiceCareAgent().set(request=intent.route, faq=faq_text)
    output = ChatOutput(_id=nodes["ChatOutput"]["id"]).set(input_value=agent.reply_message)
    generated = Graph(start=chat, end=output).dump(name="VoiceCare")["data"]
    fresh = {node["data"]["type"]: node for node in generated["nodes"]}
    template(fresh["VoiceCareAgent"])["deepseek_api_key"].update(
        value=credential.get("value"), load_from_db=bool(credential.get("load_from_db"))
    )

    for column, kind in enumerate(("ChatInput", "VoiceCareIntent", "VoiceCareAgent", "ChatOutput")):
        if kind in ("ChatInput", "ChatOutput"):
            if fresh[kind]["id"] != nodes[kind]["id"]:
                raise SystemExit("Couldn't preserve the original chat node IDs.")
            fresh[kind] = nodes[kind]
        fresh[kind]["position"] = {"x": 90 + column * 380, "y": 150}

    return graph | {"nodes": list(fresh.values()), "edges": generated["edges"]}


def main():
    settings = dict(line.split("=", 1) for line in RUNTIME_CONFIG.read_text().splitlines() if line)
    path = f"/flows/{settings['STUDIO_DRAFT_ID']}"
    with httpx.Client(base_url="http://127.0.0.1:7860/api/v1",
                      headers={"x-api-key": settings["STUDIO_DRAFT_KEY"]}, timeout=20) as client:
        draft = client.get(path).raise_for_status().json()
        version = draft.get("version_token")
        if draft["locked"] or not version:
            raise SystemExit("Expected an editable draft with a version token.")
        upgraded = upgrade(draft["data"])
        if upgraded is None:
            print("The draft already has the intent-routing nodes.")
            return
        try:
            with os.fdopen(os.open(DRAFT_BACKUP, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as backup:
                json.dump(draft, backup, ensure_ascii=False)
        except FileExistsError:
            pass
        response = client.patch(path, headers={"If-Match": version}, json={"data": upgraded})
        response.raise_for_status()
        print(f"Updated Studio draft {draft['id']} with four nodes.")


if __name__ == "__main__":
    main()
