"""Exercise the local VoiceCare gateway with a single-use activation file."""

import argparse
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4


def call(base, path, body=None, token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    try:
        with urlopen(Request(base + path, data=data, headers=headers), timeout=55) as response:
            return response.status, json.load(response)
    except HTTPError as response:
        return response.code, json.load(response)


def expect(condition, description):
    if not condition:
        raise SystemExit(f"FAILED: {description}")
    print(f"PASS: {description}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("activation_file", type=Path)
    parser.add_argument("device_id_file", type=Path)
    parser.add_argument("--base", default="http://127.0.0.1:18081")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    activation = {"activationCode": args.activation_file.read_text().strip()}
    activate = "/api/v1/activate"
    chat = "/api/v1/chat"
    expect(call(base, "/healthz") == (200, {"ok": True}), "gateway health")
    status, device = call(base, activate, activation)
    expect(status == 201, "device activation")
    with os.fdopen(os.open(args.device_id_file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as file:
        file.write(device["deviceId"])
    token = device["deviceToken"]
    expect(call(base, activate, activation)[0] == 401, "activation code can only be used once")

    first = {"message": "如何申请退货？", "requestId": str(uuid4()), "sessionId": None}
    expect(call(base, chat, first)[0] == 401, "unauthenticated requests are rejected")
    status, reply = call(base, chat, first, token)
    expect(status == 200 and "进入售后申请" in reply.get("answer", ""), "published FAQ reply")
    expect(call(base, chat, first, token) == (status, reply), "same request reuses its result")

    follow_up = {"message": "我的退款到账了吗？", "requestId": str(uuid4()), "sessionId": reply["sessionId"]}
    status, result = call(base, chat, follow_up, token)
    expect(status == 200 and result.get("sessionId") == reply["sessionId"]
           and "无法查询个人订单" in result.get("answer", ""), "continuing session and personal-status fallback")
    unknown = {"message": "三角形怎么证明？", "requestId": str(uuid4())}
    status, result = call(base, chat, unknown, token)
    expect(status == 200 and result.get("sessionId") != reply["sessionId"]
           and "无法确认" in result.get("answer", ""), "new session and no-match fallback")


if __name__ == "__main__":
    main()
