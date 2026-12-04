"""Copy the saved Langflow graph, lock it, and verify its reply with the gateway key."""

import argparse
import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import UUID, uuid4

from bootstrap import API, DRAFT, GATEWAY_ENV, login, request


def verify(flow_id, api_key, checks):
    session = str(uuid4())
    for index, (question, expected) in enumerate(checks, start=1):
        body = json.dumps({
            "input_value": question, "input_type": "chat", "output_type": "chat", "session_id": session,
        }).encode()
        headers = {"x-api-key": api_key, "Content-Type": "application/json", "Accept": "application/json"}
        with urlopen(Request(f"{API}/run/{flow_id}", data=body, headers=headers), timeout=50) as response:
            reply = json.load(response)
        answers = [output.get("results", {}).get("message", {}).get("text")
                   for group in reply.get("outputs", []) for output in group.get("outputs", [])]
        answers = [answer for answer in answers if isinstance(answer, str) and answer.strip()]
        if reply.get("session_id") != session or len(answers) != 1 or expected not in answers[0]:
            raise SystemExit(f"Candidate failed acceptance check {index}. Gateway configuration was not changed.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft-id", type=UUID)
    parser.add_argument("--name", required=True)
    parser.add_argument("--expect", nargs=2, action="append", required=True, metavar=("QUESTION", "REPLY_TEXT"))
    args = parser.parse_args()
    if len(args.expect) > 4:
        parser.error("Use up to four checks per publish to stay within the public gateway's burst limit.")
    if any(not question.strip() or not expected.strip() for question, expected in args.expect):
        parser.error("Acceptance questions and expected reply text must be non-empty.")
    api_key = next((line.partition("=")[2] for line in GATEWAY_ENV.read_text().splitlines()
                    if line.startswith("LANGFLOW_API_KEY=")), None)
    if not api_key:
        raise SystemExit("Gateway API key is missing from the Langflow runtime.")
    token = login()
    flows = request("flows/?remove_example_flows=true&header_flows=true", token=token)
    draft_ids = [str(args.draft_id)] if args.draft_id else [flow["id"] for flow in flows if flow["name"] == DRAFT]
    if len(draft_ids) != 1:
        raise SystemExit("Expected exactly one draft. Select a draft with --draft-id.")
    draft = request(f"flows/{draft_ids[0]}", token=token)
    if draft.get("locked") or not draft.get("data", {}).get("nodes"):
        raise SystemExit("Select an editable, non-empty workflow.")
    previous = [flow for flow in flows if flow["name"] == args.name]
    if previous:
        if len(previous) != 1:
            raise SystemExit("Release name must identify exactly one snapshot.")
        candidate = request(f"flows/{previous[0]['id']}", token=token)
        if candidate["data"] != draft["data"]:
            raise SystemExit("Release name already refers to a different workflow.")
    else:
        candidate = request("flows/", token=token, body={
            "name": args.name, "description": draft.get("description"), "data": draft["data"], "locked": True,
        })
    if not candidate.get("locked"):
        raise SystemExit("Release candidate is not locked.")
    flow_id = str(UUID(candidate["id"]))
    verify(flow_id, api_key, args.expect)
    print(flow_id)


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        raise SystemExit(f"Langflow publication failed (HTTP {error.code}).") from None
