"""Generate local credentials for the isolated VoiceCare deployment."""

import argparse
import base64
import os
import secrets
from pathlib import Path


def write_private(path, text):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        file.write(text)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runtime", type=Path)
    args = parser.parse_args()
    runtime = args.runtime.resolve()
    runtime.mkdir(mode=0o700, parents=True, exist_ok=True)
    langflow_env = runtime / "langflow.env"
    if not langflow_env.exists():
        settings = {
            "LANGFLOW_SUPERUSER": "voicecare-admin",
            "LANGFLOW_SUPERUSER_PASSWORD": secrets.token_urlsafe(24) + "Aa1",
            "LANGFLOW_SECRET_KEY": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii"),
        }
        write_private(langflow_env, "".join(f"{name}={value}\n" for name, value in settings.items()))
    gateway_env = runtime / "gateway.env"
    if not gateway_env.exists():
        write_private(gateway_env, "# Populated after the VoiceCare flow is created\n")


if __name__ == "__main__":
    main()
