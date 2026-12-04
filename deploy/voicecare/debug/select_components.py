"""Build an index for the chat nodes used by the hosted VoiceCare debug workspace."""

import hashlib
from importlib.util import find_spec
from pathlib import Path

import orjson


package = Path(find_spec("lfx").origin).parent
original = orjson.loads((package / "_assets" / "component_index.json").read_bytes())
components = dict(original["entries"])["input_output"]
selected = {name: components[name] for name in ("ChatInput", "ChatOutput")}
index = {"version": original["version"], "entries": [["input_output", selected]],
         "metadata": {"num_components": len(selected), "num_modules": 1}}
index["sha256"] = hashlib.sha256(orjson.dumps(index, option=orjson.OPT_SORT_KEYS)).hexdigest()
Path("/app/voicecare-debug-index.json").write_bytes(orjson.dumps(index))
