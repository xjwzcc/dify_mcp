#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

directory=$(cd -- "$(dirname -- "$0")" && pwd)
root=/opt/voicecare
source_dir=$root/source/deploy/voicecare
runtime=$root/runtime
gateway=voicecare-pilot-voicecare-gateway-1
langflow=voicecare-pilot-langflow-1
env_file=$runtime/gateway.env
export VOICECARE_RUNTIME_DIR=$runtime

exec 9>"$runtime/flow-publish.lock"
flock -n 9
work=$(mktemp -d "$runtime/flow-publish.XXXXXX")
cleanup() {
    if [ -s "$work/device" ]; then
        docker exec "$gateway" node server.cjs revoke "$(cat "$work/device")" >/dev/null 2>&1 || true
    fi
    rm -rf -- "$work"
}
trap cleanup EXIT

compose() {
    docker compose --project-directory "$source_dir" -f "$source_dir/compose.yaml" \
        -f "$runtime/registry.yaml" -f "$runtime/ecs-trial.yaml" -f "$runtime/guest-runtime.yaml" \
        --profile gateway "$@"
}
restart_gateway() {
    compose up -d --no-deps --no-build --pull never --force-recreate voicecare-gateway
}

previous=$(docker exec "$gateway" printenv LANGFLOW_FLOW_ID)
candidate=$(docker exec -i -e PYTHONPATH=/app/pilot "$langflow" python - "$@" < "$directory/pilot/publish.py")

cp -p -- "$env_file" "$work/previous.env"
python3 - "$work" "$previous" "$candidate" <<'PY'
import sys
from pathlib import Path
from uuid import UUID

work, previous, candidate = Path(sys.argv[1]), *sys.argv[2:]
assert str(UUID(previous)) == previous and str(UUID(candidate)) == candidate
lines = (work / "previous.env").read_text().splitlines(keepends=True)
matches = [i for i, line in enumerate(lines) if line.startswith("LANGFLOW_FLOW_ID=")]
if len(matches) != 1 or lines[matches[0]].strip() != f"LANGFLOW_FLOW_ID={previous}":
    raise SystemExit("Running gateway and saved flow ID differ.")
lines[matches[0]] = f"LANGFLOW_FLOW_ID={candidate}\n"
(work / "candidate.env").write_text("".join(lines))
PY

rollback() {
    trap - ERR
    mv -f -- "$work/previous.env" "$env_file"
    restart_gateway
    printf 'Restored workflow %s\n' "$previous" >&2
}
trap rollback ERR

if [ "$previous" != "$candidate" ]; then
    mv -f -- "$work/candidate.env" "$env_file"
    restart_gateway
fi
for attempt in $(seq 1 12); do
    if curl -fsS --max-time 2 http://127.0.0.1:18081/healthz >/dev/null 2>&1; then break; fi
    sleep 1
done
test "$(docker exec "$gateway" printenv LANGFLOW_FLOW_ID)" = "$candidate"
python3 - "$work/device" "$@" <<'PY'
import json
import sys
from pathlib import Path
from urllib.request import Request, urlopen
from uuid import uuid4

base = "https://shixunlab.cc/voicecare/api/v1"


def post(path, payload, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = Request(f"{base}/{path}", data=json.dumps(payload).encode(), headers=headers)
    with urlopen(request, timeout=55) as response:
        return json.load(response)


guest = post("guest", {})
Path(sys.argv[1]).write_text(guest["deviceId"])
session_id = None
checks = (sys.argv[i + 1:i + 3] for i, arg in enumerate(sys.argv) if arg == "--expect")
for index, (question, expected) in enumerate(checks, start=1):
    reply = post("chat", {"message": question, "requestId": str(uuid4()), "sessionId": session_id}, guest["deviceToken"])
    if expected not in reply["answer"] or (session_id and session_id != reply["sessionId"]):
        raise SystemExit(f"Public gateway failed acceptance check {index}.")
    session_id = reply["sessionId"]
    print(f"PASS public gateway check {index}", flush=True)
with urlopen("https://shixunlab.cc/healthz", timeout=5) as response:
    if not json.load(response)["ok"]:
        raise SystemExit("Teaching service health check failed.")
PY
trap - ERR
printf 'Published workflow %s (previous %s)\n' "$candidate" "$previous"
