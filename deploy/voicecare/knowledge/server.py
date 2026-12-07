"""Private on-ECS embedding worker and hotel retrieval service."""

from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import logging
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock, Thread
import time

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from hotel_retrieval import rank_passages

MODEL = "BAAI/bge-small-zh-v1.5"
REVISION = "bge-small-zh-v1.5-9507db3-int8"
CATEGORIES = {"hotel", "member", "room", "nearby"}


class Embedder:
    def __init__(self, root):
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        options.inter_op_num_threads = 1
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        self.model = ort.InferenceSession(str(root / "model_quantized.onnx"), options,
                                           providers=["CPUExecutionProvider"])
        self.tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=512)
        self.tokenizer.enable_padding()
        self.lock = Lock()
        self.inputs = {item.name for item in self.model.get_inputs()}

    def encode(self, text, *, query=False):
        if query:
            text = ["为这个句子生成表示以用于检索相关文章：" + item for item in text]
        with self.lock:
            tokens = self.tokenizer.encode_batch(text)
            inputs = {
                "input_ids": np.array([row.ids for row in tokens], dtype=np.int64),
                "attention_mask": np.array([row.attention_mask for row in tokens], dtype=np.int64),
                "token_type_ids": np.array([row.type_ids for row in tokens], dtype=np.int64),
            }
            vectors = self.model.run(["sentence_embedding"], {name: inputs[name] for name in self.inputs})[0]
        vectors /= np.maximum(np.linalg.norm(vectors, axis=1, keepdims=True), 1e-12)
        return vectors.astype(np.float16)


def text_key(text):
    return sha256(text.encode()).hexdigest()


class LibraryIndex:
    def __init__(self, directory, embedder):
        self.source = directory / "library.json"
        self.cache = directory / "hotel-vectors.npz"
        self.embedder = embedder
        self.documents = []
        self.stamp = None
        self.vectors = self.load_vectors()
        self.lock = Lock()
        self.failure = False

    def load_vectors(self):
        try:
            with np.load(self.cache, allow_pickle=False) as archive:
                keys, vectors = archive["keys"], archive["vectors"]
                if archive["revision"].item() == REVISION and vectors.shape == (len(keys), 512):
                    return dict(zip(keys.tolist(), vectors))
        except (OSError, KeyError, ValueError):
            pass
        return {}

    def snapshot(self):
        with self.lock:
            try:
                current = self.source.stat().st_mtime_ns
            except FileNotFoundError:
                current = None
            if self.stamp != current:
                try:
                    self.documents = json.loads(self.source.read_text())
                except FileNotFoundError:
                    self.documents = []
                self.stamp = current
            return self.documents, self.vectors

    def update(self):
        documents, vectors = self.snapshot()
        passages = {text_key(chunk["text"]): chunk["text"] for doc in documents for chunk in doc["chunks"]}
        if passages.keys() == vectors.keys():
            return
        updated = {key: vectors[key] for key in passages.keys() & vectors.keys()}
        pending = [key for key in passages if key not in updated]
        for cursor in range(0, len(pending), 4):
            keys = pending[cursor:cursor + 4]
            batch = self.embedder.encode([passages[key] for key in keys])
            updated.update(zip(keys, batch))
        with NamedTemporaryFile(dir=self.cache.parent, delete=False) as temporary:
            path = Path(temporary.name)
            try:
                matrix = np.stack(list(updated.values())) if updated else np.empty((0, 512), dtype=np.float16)
                np.savez(temporary, revision=REVISION, keys=np.array(list(updated), dtype="U64"), vectors=matrix)
                temporary.flush()
                path.replace(self.cache)
            finally:
                path.unlink(missing_ok=True)
        with self.lock:
            self.vectors = updated

    def watch(self):
        while True:
            try:
                self.update()
                self.failure = False
            except (OSError, RuntimeError, ValueError):
                logging.exception("Hotel embedding index could not be updated")
                self.failure = True
            time.sleep(3)

    def status(self):
        documents, vectors = self.snapshot()
        ready = {doc["id"]: sum(text_key(chunk["text"]) in vectors for chunk in doc["chunks"])
                 for doc in documents}
        total = sum(len(doc["chunks"]) for doc in documents)
        status = "error" if self.failure else "ready" if sum(ready.values()) == total else "indexing"
        return {"model": MODEL, "indexed": ready, "state": status, "total": total, "ready": sum(ready.values())}

    def search(self, query, category, mode, limit, minimum):
        documents, vectors = self.snapshot()
        selected = [doc for doc in documents if not category or doc["category"] == category]
        scores = {}
        if mode != "keyword" and vectors:
            passages = dict.fromkeys(chunk["text"] for doc in selected for chunk in doc["chunks"])
            current = [(text, vectors[key]) for text in passages if (key := text_key(text)) in vectors]
            if current:
                needle = self.embedder.encode([query], query=True)[0]
                for start in range(0, len(current), 256):
                    batch = current[start:start + 256]
                    similarity = np.stack([vector for _, vector in batch]) @ needle
                    scores.update((text, float(value)) for (text, _), value in zip(batch, similarity))
        return {"mode": mode, "index": self.status(),
                "results": rank_passages(selected, category, query, scores, mode=mode,
                                          limit=limit, minimum=minimum)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def reply(self, status, body):
        payload = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path == "/status":
            return self.reply(200, self.server.index.status())
        self.reply(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/search":
            return self.reply(404, {"error": "not_found"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 16000:
                raise ValueError
            data = json.loads(self.rfile.read(length))
            query = data["query"].strip()
            category = data.get("category", "")
            mode = data.get("mode", "hybrid")
            limit = data.get("limit", 5)
            minimum = data.get("minimum", 0.47)
            if (not 0 < len(query) <= 2000 or category not in CATEGORIES | {""}
                    or mode not in {"hybrid", "keyword", "semantic"} or type(limit) is not int or not 1 <= limit <= 10
                    or type(minimum) not in {int, float} or not 0.3 <= minimum <= 0.95):
                raise ValueError
        except (AttributeError, KeyError, TypeError, ValueError):
            return self.reply(400, {"error": "invalid_input"})
        try:
            return self.reply(200, self.server.index.search(query, category, mode, limit, minimum))
        except (OSError, RuntimeError, ValueError):
            logging.exception("Hotel retrieval failed")
            return self.reply(503, {"error": "retrieval_unavailable"})


if __name__ == "__main__":
    directory = Path(os.environ.get("VOICECARE_HOTEL_DATA", "/app/voicecare-hotel"))
    embedder = Embedder(Path(os.environ.get("VOICECARE_MODEL_DIR", "/app/knowledge-model")))
    index = LibraryIndex(directory, embedder)
    Thread(target=index.watch, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", 18085), Handler)
    server.index = index
    server.serve_forever()
