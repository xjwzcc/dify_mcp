"""React Flow handle serialization shared by VoiceCare canvas builders."""

import json


def handle_id(handle):
    return json.dumps(handle, ensure_ascii=False).replace('"', "œ")


def canvas_edge(edge):
    source = handle_id(edge["data"]["sourceHandle"])
    target = handle_id(edge["data"]["targetHandle"])
    return edge | {
        "id": f"reactflow__edge-{edge['source']}{source}-{edge['target']}{target}".replace(" ", ""),
        "sourceHandle": source, "targetHandle": target, "selected": False,
    }
