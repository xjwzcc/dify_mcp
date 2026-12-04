"""Update only the VoiceCare draft. Read optional FAQ and model credentials from stdin."""

import json
import sys
from urllib.error import HTTPError

from bootstrap import DRAFT, PREPARED_FLOW, login, request


CREDENTIAL = "VOICECARE_DEEPSEEK_API_KEY"


def faq_template(graph):
    nodes = [node for node in graph["nodes"] if node["data"].get("type") == "VoiceCareFAQ"]
    if len(nodes) != 1:
        raise SystemExit("Expected exactly one VoiceCare FAQ node in the draft")
    return nodes[0]["data"]["node"]["template"]


def validate_faq(entries):
    if not isinstance(entries, list) or not entries:
        raise SystemExit("FAQ must contain at least one entry")
    for index, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict) or not isinstance(entry.get("answer"), str) or not entry["answer"].strip():
            raise SystemExit(f"FAQ entry {index} needs a non-empty answer")
        keywords = entry.get("keywords")
        if not isinstance(keywords, list) or not keywords or any(not isinstance(word, str) or not word.strip() for word in keywords):
            raise SystemExit(f"FAQ entry {index} needs non-empty keyword phrases")


def store_credential(token, key):
    variables = request("variables/", token=token)
    previous = next((item for item in variables if item["name"] == CREDENTIAL and item.get("is_owner")), None)
    body = {"name": CREDENTIAL, "value": key, "type": "Credential", "default_fields": []}
    if previous:
        body["id"] = previous["id"]
        request(f"variables/{previous['id']}", token=token, body=body, method="PATCH")
    else:
        request("variables/", token=token, body=body)


def main():
    payload = json.load(sys.stdin)
    faq = payload.get("faq")
    key = payload.get("deepseek_api_key", "").strip()
    if faq is not None:
        validate_faq(faq)

    generated = faq_template(json.loads(PREPARED_FLOW.read_text(encoding="utf-8"))["data"])
    token = login()
    flows = request("flows/?remove_example_flows=true&header_flows=true", token=token)
    matches = [flow for flow in flows if flow["name"] == DRAFT]
    if len(matches) != 1:
        raise SystemExit("Could not identify exactly one VoiceCare draft")
    path = f"flows/{matches[0]['id']}"
    draft = request(path, token=token)
    if draft.get("locked") or not draft.get("version_token"):
        raise SystemExit("VoiceCare draft must be editable and have a version token")
    current = faq_template(draft["data"])
    current["code"] = generated["code"]
    model_field = current.setdefault("deepseek_api_key", generated["deepseek_api_key"])
    if faq is not None:
        current["faq"]["value"] = json.dumps(faq, ensure_ascii=False, indent=2)
    if key:
        store_credential(token, key)
        model_field.update(value=CREDENTIAL, load_from_db=True)
    request(path, token=token, body={"data": draft["data"]}, method="PATCH", version_token=draft["version_token"])
    print(f"Updated draft {draft['id']} (FAQ {'loaded' if faq is not None else 'retained'}, "
          f"DeepSeek {'bound' if model_field.get('value') else 'awaiting credential'})")


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        raise SystemExit(f"Langflow staging failed at {error.url} (HTTP {error.code})") from None
