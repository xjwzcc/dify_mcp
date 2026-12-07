"""Keyword matching and ranked fusion shared by the hotel workflows."""

import re
import unicodedata


def terms(text):
    words = re.findall(r"[a-z0-9]{2,}|[\u3400-\u9fff]+", unicodedata.normalize("NFKC", text).lower())
    return {token for word in words
            for token in ([word] if word.isascii() or len(word) < 2
                          else (word[i:i + 2] for i in range(len(word) - 1)))
            if token not in {"酒店", "请问", "小璟", "怎么", "可以", "一下", "附近", "周边", "有什", "什么"}}


TOPICS = (
    ("早餐", "早饭", "早膳"), ("停车", "车位", "泊车"), ("会员", "积分", "权益"),
    ("大床", "双床", "床型"), ("亲子", "儿童"), ("寄存", "行李"),
    ("入住", "退房", "离店"), ("餐饮", "美食", "小吃"), ("交通", "地铁", "公交"),
)


def topics(text):
    return {index for index, alternatives in enumerate(TOPICS) if any(word in text for word in alternatives)}


def index_texts(chunk):
    return chunk.get("children") or [chunk["text"]]


def rank_passages(documents, category, query, semantic_scores=None, *, mode="hybrid", limit=5, minimum=0.47):
    query_terms = terms(query)
    query_topics = topics(query)
    query_folded = query.casefold()
    candidates = {}
    for doc in documents:
        if category and doc.get("category") != category:
            continue
        title = doc["title"]
        title_overlap = len(query_terms & terms(title))
        for index, chunk in enumerate(doc["chunks"], 1):
            strong = sum(keyword.casefold() in query_folded for keyword in chunk.get("keywords", []))
            texts = index_texts(chunk)
            keyword_scores = []
            for text in texts:
                overlap = len(query_terms & terms(text))
                matching_topics = len(query_topics & topics(text))
                keyword_scores.append(strong * 6 + matching_topics * 2 + overlap + title_overlap * 0.5
                                      if strong or matching_topics or overlap >= 2 or (overlap == 1 and len(query_terms) <= 2)
                                      else 0)
            keyword_index = max(range(len(texts)), key=keyword_scores.__getitem__)
            lexical = keyword_scores[keyword_index]
            vector_scores = {position: semantic_scores[text] for position, text in enumerate(texts)
                             if semantic_scores and text in semantic_scores}
            vector_index = max(vector_scores, key=vector_scores.__getitem__, default=None)
            semantic = vector_scores.get(vector_index)
            semantic_hit = semantic is not None and semantic >= minimum
            if (not lexical or mode == "semantic") and (not semantic_hit or mode == "keyword"):
                continue
            key = (doc.get("id") or title, chunk["text"])
            previous = candidates.get(key)
            if previous and previous["keyword_score"] >= lexical:
                continue
            candidates[key] = {"document_id": doc.get("id"), "category": doc.get("category"),
                               "title": title, "segment": index, "text": chunk["text"], "keyword_score": lexical,
                               "semantic_score": round(semantic, 4) if semantic is not None else None,
                               "semantic_hit": semantic_hit}
            if chunk.get("children"):
                if lexical and mode != "semantic":
                    candidates[key]["keyword_child"] = {"number": keyword_index + 1, "text": texts[keyword_index]}
                if semantic_hit and mode != "keyword":
                    candidates[key]["semantic_child"] = {"number": vector_index + 1, "text": texts[vector_index]}

    rows = list(candidates.values())
    if mode != "semantic":
        keyword = sorted((row for row in rows if row["keyword_score"]), key=lambda row: -row["keyword_score"])
    else:
        keyword = []
    if mode != "keyword":
        vector = sorted((row for row in rows if row["semantic_hit"]), key=lambda row: -row["semantic_score"])
    else:
        vector = []
    for row in rows:
        row["matched_by"] = []
        row["score"] = 0.0
    for channel, ranked in (("keyword", keyword), ("semantic", vector)):
        for rank, row in enumerate(ranked, 1):
            row["matched_by"].append(channel)
            row["score"] += 1 / (30 + rank)
    return sorted(rows, key=lambda row: -row["score"])[:limit]
