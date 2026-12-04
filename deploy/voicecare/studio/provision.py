"""Provision one invited editor and a credential-separated release owner on the cloud host."""

import argparse
import json
import os
import re
import secrets
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from uuid import uuid4

from bootstrap import PREPARED_FLOW, login, prepare_flow, request
from stage import CREDENTIAL, faq_template, store_credential, validate_faq


DRAFT_NAME = "VoiceCare 在线编辑草稿"
RUNTIME_CONFIG = Path("/app/data/voicecare-studio.env")


def provision(debug_only=False):
    if RUNTIME_CONFIG.exists() and not debug_only:
        print("Studio already provisioned.")
        return
    settings = json.load(sys.stdin)
    editor = settings["editor"]
    password = settings["password"]
    origin = settings["origin"].rstrip("/")
    address = urlsplit(origin)
    if (not re.fullmatch(r"[a-zA-Z0-9_.-]{3,64}", editor) or len(password) < 16
            or address.scheme != "https" or not address.hostname or address.path
            or address.username or address.password or address.query or address.fragment):
        raise SystemExit("Provide an invited username, strong password, and HTTPS origin.")
    admin_token = login()
    users = request("users/?" + urlencode({"username": editor, "limit": 10}), token=admin_token)["users"]
    invited = next((user for user in users if user["username"] == editor), None)
    if invited is None:
        invited = request("users/", token=admin_token, body={"username": editor, "password": password})
    if invited["is_superuser"]:
        raise SystemExit("The editor must be a non-superuser.")
    if not invited["is_active"]:
        request(f"users/{invited['id']}", token=admin_token, body={"is_active": True}, method="PATCH")
    account = request("login", form=True, body={"username": editor, "password": password})
    editor_token = account["access_token"]
    editor_account = request("users/whoami", token=editor_token)
    if editor_account["is_superuser"] or not editor_account["is_active"]:
        raise SystemExit("The editor must be an active non-superuser.")

    model_key = settings.get("deepseek_api_key", "").strip()
    if model_key:
        if not debug_only:
            store_credential(admin_token, model_key)
        store_credential(editor_token, model_key)
    existing = request("flows/?remove_example_flows=true&header_flows=true", token=editor_token)
    drafts = [flow for flow in existing if flow["name"] == DRAFT_NAME]
    if len(drafts) > 1:
        raise SystemExit("Expected at most one online editing draft.")
    if drafts:
        draft = drafts[0]
    else:
        prepare_flow()
        flow = json.loads(PREPARED_FLOW.read_text())
        template = faq_template(flow["data"])
        if "faq" in settings:
            validate_faq(settings["faq"])
            template["faq"]["value"] = json.dumps(settings["faq"], ensure_ascii=False, indent=2)
        if model_key:
            template["deepseek_api_key"].update(value=CREDENTIAL, load_from_db=True)
        draft = request("flows/", token=editor_token, body=flow | {"name": DRAFT_NAME, "locked": False})

    if debug_only:
        print("Provisioned editor-only draft " + draft["id"])
        return

    configuration = {
        "STUDIO_ORIGIN": origin, "STUDIO_EDITOR": editor, "STUDIO_DRAFT_ID": draft["id"],
        "STUDIO_DRAFT_KEY": request("api_key/", token=editor_token, body={"name": "VoiceCare draft reader"})["api_key"],
        "STUDIO_RELEASE_KEY": request("api_key/", token=admin_token, body={"name": "VoiceCare release owner"})["api_key"],
        "STUDIO_ROUTE_ID": str(uuid4()), "STUDIO_RELAY_KEY": secrets.token_urlsafe(48),
        "STUDIO_PROXY_KEY": secrets.token_urlsafe(48),
    }
    temporary = RUNTIME_CONFIG.with_suffix(".tmp")
    with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as output:
        for key, value in configuration.items():
            if "\n" in value or "\r" in value:
                raise SystemExit("Invalid runtime configuration value.")
            output.write(f"{key}={value}\n")
    temporary.replace(RUNTIME_CONFIG)
    print("Provisioned editing draft " + draft["id"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--debug-only", action="store_true")
    try:
        provision(parser.parse_args().debug_only)
    except HTTPError as error:
        raise SystemExit(f"Workspace provisioning failed on {urlsplit(error.url).path} (HTTP {error.code}).") from None
