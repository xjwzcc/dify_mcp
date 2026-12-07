"""Fetch and verify the pinned quantized Chinese retrieval model."""

from hashlib import sha256
from pathlib import Path
import sys
from urllib.request import urlopen

REVISION = "9507db33464b5da99a532ac26b2a251767cbc62b"
FILES = {
    "onnx/model_quantized.onnx": "99a6e522710c00220c89f8c52e0cc5aa09d4cbb1c34c0e932eab3a9dfdc65df3",
    "onnx/model_quantized.onnx_data": "952623481ca8beea884e3d3c9ecaf8a3c7bf1d0c21de29e970cd31af9d37a90b",
    "tokenizer.json": "3d09c84ebd10306706a79a8276b3ab736a40d8ec03251c7639f4e52c3a1a4f8e",
}
root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
for item, expected in FILES.items():
    dest = root / Path(item).name
    for host in ("https://huggingface.co", "https://hf-mirror.com"):
        try:
            url = f"{host}/onnx-community/bge-small-zh-v1.5-ONNX/resolve/{REVISION}/{item}"
            with urlopen(url, timeout=30) as response:
                data = response.read(30_000_000)
            if sha256(data).hexdigest() != expected:
                raise ValueError("Model artifact digest does not match")
            dest.write_bytes(data)
            break
        except (OSError, ValueError):
            continue
    else:
        raise SystemExit(f"Unable to fetch verified model file {item}")
