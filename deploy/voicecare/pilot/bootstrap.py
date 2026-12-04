"""Create a locked VoiceCare pilot flow and an editable copy in Langflow 1.13.5."""

import json
import os
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = "http://127.0.0.1:7860/api/v1"
ACTIVE = "VoiceCare 客服试点"
DRAFT = "VoiceCare 客服草稿"
GATEWAY_ENV = Path("/app/data/voicecare-gateway.env")
PREPARED_FLOW = Path("/app/data/voicecare-prepared-flow.json")


def request(path, *, token=None, body=None, form=False, method=None, version_token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if version_token:
        headers["If-Match"] = version_token
    data = None
    if body is not None:
        if form:
            headers["Content-Type"] = "application/x-www-form-urlencoded"
            data = urlencode(body).encode()
        else:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode()
    with urlopen(Request(f"{API}/{path}", data=data, headers=headers, method=method), timeout=30) as response:
        return json.load(response)


def prepare_flow():
    from lfx.components.input_output import ChatInput, ChatOutput
    from lfx.graph import Graph

    from faq_component import VoiceCareFAQ

    faq_text = Path(__file__).with_name("faq.json").read_text(encoding="utf-8")
    chat_input = ChatInput()
    faq = VoiceCareFAQ().set(question=chat_input.message_response, faq=faq_text)
    chat_output = ChatOutput().set(input_value=faq.reply_message)
    flow = Graph(start=chat_input, end=chat_output).dump(
        name=ACTIVE,
        description="VoiceCare 试点，使用公开资料整理的通用测试 FAQ 验证分流、问答及会话链路。",
    )
    nodes = {node["id"]: node for node in flow["data"]["nodes"]}
    for index, component in enumerate((chat_input, faq, chat_output)):
        nodes[component._id]["position"] = {"x": 90 + index * 365, "y": 150}
    PREPARED_FLOW.write_text(json.dumps(flow, ensure_ascii=False), encoding="utf-8")


def login():
    account = request("login", body={
        "username": os.environ["LANGFLOW_SUPERUSER"],
        "password": os.environ["LANGFLOW_SUPERUSER_PASSWORD"],
    }, form=True)
    return account["access_token"]


def main():
    token = login()
    existing = request("flows/?remove_example_flows=true&header_flows=true", token=token)
    flows = {flow["name"]: flow["id"] for flow in existing}
    for name, locked in ((ACTIVE, True), (DRAFT, False)):
        if name not in flows:
            flow = json.loads(PREPARED_FLOW.read_text(encoding="utf-8"))
            created = request("flows/", token=token, body=flow | {"name": name, "locked": locked})
            flows[name] = created["id"]
    if not GATEWAY_ENV.exists():
        api_key = request("api_key/", token=token, body={"name": "VoiceCare gateway"})["api_key"]
        with os.fdopen(os.open(GATEWAY_ENV, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as file:
            file.write(f"LANGFLOW_API_KEY={api_key}\nLANGFLOW_FLOW_ID={flows[ACTIVE]}\n")
    print(f"Active flow {flows[ACTIVE]}\nDraft flow {flows[DRAFT]}")


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--prepare"]:
            prepare_flow()
        else:
            main()
    except HTTPError as error:
        print(f"Langflow bootstrap failed at {error.url} (HTTP {error.code})", file=sys.stderr)
        sys.exit(1)
