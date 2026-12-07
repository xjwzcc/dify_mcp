"""Private on-ECS embedding worker and hotel retrieval service."""

from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import logging
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from threading import Lock, Thread
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from hotel_retrieval import index_texts, rank_passages

MODEL = "BAAI/bge-small-zh-v1.5"
REVISION = "bge-small-zh-v1.5-9507db3-int8"
CATEGORIES = {"hotel", "member", "room", "nearby"}
CUSTOM_CATEGORY = re.compile(r"custom-[0-9a-f]{32}")
DOCUMENT_ID = re.compile(r"[0-9a-f]{64}")
VECTOR_LIMIT = 36 * 1024 * 1024


class RemoteStorage:
    def __init__(self, endpoint, key):
        if len(key) < 32:
            raise ValueError("Missing knowledge storage key")
        self.endpoint = endpoint.rstrip("/") + "/internal/knowledge"
        self.authorization = "Bearer " + key

    def request(self, path, *, payload=None, etag=None, maximum=VECTOR_LIMIT):
        headers = {"Authorization": self.authorization}
        if etag:
            headers["If-None-Match"] = etag
        request = Request(self.endpoint + path, headers=headers, data=payload,
                          method="PUT" if payload is not None else "GET")
        try:
            with urlopen(request, timeout=20 if payload is not None or path == "/vectors" else 5) as response:
                data = response.read(maximum + 1)
                if len(data) > maximum:
                    raise ValueError("Remote knowledge response exceeds its limit")
                return data, response.headers.get("ETag")
        except HTTPError as error:
            if (path, error.code) in {("/catalog", 304), ("/vectors", 404)}:
                return None, etag
            raise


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
    def __init__(self, directory, embedder, remote=None):
        self.source = directory / "library.json"
        self.cache = directory / "hotel-vectors.npz"
        self.embedder = embedder
        self.remote = remote
        self.documents = []
        self.stamp = None
        self.last_check = 0.0
        self.vectors = self.load_vectors()
        self.lock = Lock()
        self.failure = False

    def load_vectors(self):
        try:
            path = self.cache
            if self.remote:
                data, _ = self.remote.request("/vectors")
                if data is None:
                    return {}
                path = BytesIO(data)
            with np.load(path, allow_pickle=False) as archive:
                keys, vectors = archive["keys"], archive["vectors"]
                if archive["revision"].item() == REVISION and vectors.shape == (len(keys), 512):
                    return dict(zip(keys.tolist(), vectors))
        except (OSError, KeyError, ValueError):
            pass
        return {}

    def snapshot(self):
        with self.lock:
            if self.remote:
                if time.monotonic() - self.last_check >= 1:
                    data, stamp = self.remote.request("/catalog", etag=self.stamp, maximum=3 * 1024 * 1024)
                    if data is not None:
                        documents = json.loads(data)
                        if not isinstance(documents, list):
                            raise ValueError("Remote knowledge catalog must be a list")
                        self.documents, self.stamp = documents, stamp
                    self.last_check = time.monotonic()
                return self.documents, self.vectors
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
        passages = {text_key(text): text for doc in documents for chunk in doc["chunks"] for text in index_texts(chunk)}
        if passages.keys() == vectors.keys():
            return
        updated = {key: vectors[key] for key in passages.keys() & vectors.keys()}
        pending = [key for key in passages if key not in updated]
        for cursor in range(0, len(pending), 4):
            keys = pending[cursor:cursor + 4]
            batch = self.embedder.encode([passages[key] for key in keys])
            updated.update(zip(keys, batch))
        matrix = np.stack(list(updated.values())) if updated else np.empty((0, 512), dtype=np.float16)
        arrays = {"revision": REVISION, "keys": np.array(list(updated), dtype="U64"), "vectors": matrix}
        if self.remote:
            with BytesIO() as output:
                np.savez_compressed(output, **arrays)
                self.remote.request("/vectors", payload=output.getvalue(), maximum=0)
        else:
            with NamedTemporaryFile(dir=self.cache.parent, delete=False) as temporary:
                path = Path(temporary.name)
                try:
                    np.savez(temporary, **arrays)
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
        ready = {doc["id"]: sum(all(text_key(text) in vectors for text in index_texts(chunk)) for chunk in doc["chunks"])
                 for doc in documents}
        total = sum(len(doc["chunks"]) for doc in documents)
        status = "error" if self.failure else "ready" if sum(ready.values()) == total else "indexing"
        revisions = {doc["id"]: doc.get("revision") or doc.get("updated") for doc in documents}
        return {"model": MODEL, "storage": "oss" if self.remote else "volume", "indexed": ready, "revisions": revisions,
                "state": status, "total": total, "ready": sum(ready.values())}

    def segments(self, document_id):
        documents, vectors = self.snapshot()
        doc = next((item for item in documents if item["id"] == document_id), None)
        if not doc:
            return None
        indexed = [[text_key(text) in vectors for text in index_texts(chunk)] for chunk in doc["chunks"]]
        return {"revision": doc.get("revision") or doc.get("updated"),
                "indexed": [all(segments) for segments in indexed], "subchunks": indexed}

    def search(self, query, category, mode, limit, minimum):
        documents, vectors = self.snapshot()
        selected = [doc for doc in documents if not category or doc["category"] == category]
        scores = {}
        if mode != "keyword" and vectors:
            passages = dict.fromkeys(text for doc in selected for chunk in doc["chunks"] for text in index_texts(chunk))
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
        try:
            if self.path == "/status":
                return self.reply(200, self.server.index.status())
            if self.path.startswith("/segments/") and DOCUMENT_ID.fullmatch(document_id := self.path[10:]):
                result = self.server.index.segments(document_id)
                if result is not None:
                    return self.reply(200, result)
        except (OSError, ValueError):
            return self.reply(503, {"error": "storage_unavailable"})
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
            if (not 0 < len(query) <= 2000 or not isinstance(category, str)
                    or (category not in CATEGORIES | {""} and not CUSTOM_CATEGORY.fullmatch(category))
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
    store = os.environ.get("VOICECARE_KNOWLEDGE_STORE")
    remote = RemoteStorage(store, os.environ.get("VOICECARE_KNOWLEDGE_INTERNAL_KEY", "")) if store else None
    index = LibraryIndex(directory, embedder, remote)
    Thread(target=index.watch, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", 18085), Handler)
    server.index = index
    server.serve_forever()
