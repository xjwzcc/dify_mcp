"""Hotel facts, scoped knowledge retrieval and conversation state."""

from datetime import datetime
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
import unicodedata
from zoneinfo import ZoneInfo

from agent_intents import detect_intent

HOTEL = "南京老门东金陵文璟酒店"
ADDRESS = "南京市秦淮区夫子庙街道边营43号"
FRONT_DESK = "025-58061666"
CHINA = ZoneInfo("Asia/Shanghai")
CATEGORIES = {"hotel": "酒店基础信息", "member": "酒店会员权益", "room": "酒店客房介绍", "nearby": "酒店周边"}
DATA = Path(os.environ.get("VOICECARE_HOTEL_DATA", "/app/voicecare-hotel"))

MOBILE = re.compile(r"(?<!\d)(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}(?!\d)")
REFERENCE = re.compile(r"(订单号|身份证号|预订号)\s*[:：]?\s*[A-Za-z0-9-]{6,}")
NAME = re.compile(r"(本人叫|我叫|姓名|联系人)[：:\s]*[\u4e00-\u9fff]{1,5}(?=[，,。;；\s]|$)")


def redact(text):
    return NAME.sub(r"\1[已省略]", REFERENCE.sub(r"\1[已省略]", MOBILE.sub("[手机号已省略]", text)))


def load_json(name, default):
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def save_json(name, payload):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=DATA, delete=False) as output:
        json.dump(payload, output, ensure_ascii=False, separators=(",", ":"))
        temporary = Path(output.name)
    try:
        temporary.replace(DATA / name)
    finally:
        temporary.unlink(missing_ok=True)


def session_state(scope):
    if not scope:
        return {}
    record = load_json("booking-sessions.json", {}).get(scope, {})
    return record if datetime.now(CHINA).timestamp() - record.get("updated", 0) < 1800 else {}


def write_session(scope, record):
    if not scope:
        return
    with (DATA / "session.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        now = datetime.now(CHINA).timestamp()
        saved = load_json("booking-sessions.json", {})
        recent = {key: value for key, value in saved.items()
                  if key != scope and now - value.get("updated", 0) < 1800}
        recent = dict(sorted(recent.items(), key=lambda item: item[1]["updated"])[-299:])
        save_json("booking-sessions.json", recent | {scope: record | {"updated": now}})


def key_for(message):
    if not message.session_id:
        return None
    return sha256(f"{message.flow_id or ''}:{message.session_id}".encode()).hexdigest()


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
    return {i for i, alternatives in enumerate(TOPICS) if any(word in text for word in alternatives)}


def search_library(category, query, top_k=3):
    if category not in CATEGORIES:
        return []
    query_terms = terms(query)
    query_topics = topics(query)
    scored = []
    for doc in load_json("library.json", []):
        if doc.get("category") != category:
            continue
        for chunk in doc["chunks"]:
            strong = sum(keyword.casefold() in query.casefold() for keyword in chunk.get("keywords", []))
            content = chunk["text"]
            overlap = query_terms & terms(content)
            matching_topics = query_topics & topics(content)
            if strong or matching_topics or len(overlap) >= 2 or (len(overlap) == 1 and len(query_terms) <= 2):
                score = strong * 6 + len(matching_topics) * 2 + len(overlap) + len(query_terms & terms(doc["title"])) * 0.5
                scored.append((score, doc["title"], content))
    ranked = sorted(scored, key=lambda hit: hit[0], reverse=True)
    unique = dict.fromkeys((title, content) for _, title, content in ranked)
    return list(unique)[:max(1, min(top_k, 5))]


def knowledge_reply(category, query, top_k=3):
    hits = search_library(category, query, top_k)
    if not hits:
        return f"客官，关于{CATEGORIES[category]}，小璟暂时没有可确认的资料，详情可向前台垂询：{FRONT_DESK}。"
    return "客官，这里是目前能确认的信息：\n" + "\n\n".join(
        f"{content}\n来源：{title}" for title, content in hits
    )


def record_feedback(scope, category, detail):
    if not scope:
        return False
    text = redact(detail)[:600]
    digest = sha256(f"{scope}:{text}".encode()).hexdigest()
    with (DATA / "feedback.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        records = load_json("feedback.json", [])
        if not any(row["id"] == digest for row in records):
            event = {"id": digest, "category": category, "description": text,
                     "time": datetime.now(CHINA).isoformat(timespec="seconds")}
            save_json("feedback.json", [event, *records[:499]])
    return True


def detect_hotel_route(question, booking_active=False):
    compact = re.sub(r"\s+", "", unicodedata.normalize("NFKC", question)).casefold()
    if re.search(r"投诉|举报|卫生差|不干净|太吵|噪[音声]|坏了|服务态度|漏水|太差|道歉|问题反馈", compact):
        return "feedback", "feedback"
    if re.search(r"预订|订房|订个房|订一间|房态|房价|空房|有房吗|还有房|保留房|入住.*离店|改订|取消订单", compact):
        return "booking", "booking"
    if re.search(r"天气|会下雨|气温|多少度|下雪", compact):
        return "weather", "weather"
    if re.search(r"今天几号|当前日期|星期几|周几|现在几点|当前时间|现在是什么时间", compact) or re.fullmatch(r"几点[了钟]?", compact):
        return "time", "time"
    if re.search(r"附近|周边|美食|怎么去|怎么走|路线|导航|地图|景[点区]|几公里|多远", compact):
        return "nearby", "nearby"
    if re.search(r"会员|积分|权益|升级规则", compact):
        return "knowledge", "member"
    if re.search(r"房型|套房|大床|双床|床型|客房介绍|房间介绍|面积|推荐.*房|房型区别", compact):
        return "knowledge", "room"
    if booking_active and re.search(r"\d|[两二三四五六][位人晚]|今天|明天|后天|确认预订|不用了|先不订", compact):
        return "booking", "booking"
    if re.search(r"酒店|早餐|早饭|停车|泊车|前台|电话|地址|押金|入住政策|退房|入离|亲子|行李|寄存|设施|泳池|发票", compact):
        return "knowledge", "hotel"
    return "general", "general"


def previous_turn(scope):
    if not scope:
        return {}
    previous = load_json("contexts.json", {}).get(scope, {})
    return previous if datetime.now(CHINA).timestamp() - previous.get("updated", 0) < 1800 else {}


def remember_turn(request, reply):
    scope = request.get("scope")
    if not scope:
        return
    with (DATA / "contexts.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        at = datetime.now(CHINA).timestamp()
        previous = load_json("contexts.json", {})
        recent = {key: row for key, row in previous.items() if key != scope and at - row["updated"] < 1800}
        recent = dict(sorted(recent.items(), key=lambda item: item[1]["updated"])[-299:])
        recent[scope] = {"updated": at, "route": request["route"], "category": request["category"],
                         "question": redact(request["question"])[:240], "reply": redact(reply)[:320]}
        save_json("contexts.json", recent)


def hotel_request(message, blocked_words=(), *, select_route=None, use_context=True):
    question = (message.text or "").strip()
    scope = key_for(message)
    booking = session_state(scope) if use_context else {}
    previous = previous_turn(scope) if use_context else {}
    blocked = any(word.casefold() in question.casefold() for word in blocked_words)
    match = None
    pending = booking.get("pending", False)
    if blocked:
        route, category = "general", "general"
    elif select_route:
        route, category, match = select_route(question, pending)
    else:
        route, category = detect_hotel_route(question, pending)
    lookup = question
    if (not blocked and route == "general" and previous.get("route") in {"knowledge", "nearby"}
            and re.match(r"^(那|刚才|还有呢|这些|再说|具体呢)", question)):
        route, category = previous["route"], previous["category"]
        lookup = previous["question"] + " " + question
    if route in {"weather", "time"}:
        preferred = {"weather": "weather", "time": "date"}[route] if select_route else None
        typed = detect_intent(question, preferred=preferred, extra_term=match)
    else:
        typed = {}
    if route == "weather":
        typed.setdefault("place", "")
        typed.setdefault("unsupported_date", False)
    return typed | {"question": "" if blocked else question, "lookup": "" if blocked else lookup,
                    "blocked": blocked, "scope": scope, "route": route,
                    "category": category, "booking": booking}


def feedback_reply(request, save=True):
    question = request["question"]
    categories = (("卫生", "卫生|不干净|污渍"), ("噪音", "噪|吵|隔音"),
                  ("设施", "故障|坏了|漏水"), ("服务", "态度|服务"))
    detail = re.sub(r"^\s*(我想|我要|我有)?(投诉|反馈|举报)(一下|问题)?\s*[：:，,。！？]*\s*", "", question)
    category = next((name for name, terms in categories if re.search(terms, detail)), "其他")
    prefix = "客官，抱歉给您添了困扰。"
    if len(detail.strip(" ，。！？!?")) < 4:
        return prefix + f"请告诉小璟问题出现在哪里、具体发生了什么。若需现场协助，请联系前台 {FRONT_DESK}。"
    try:
        recorded = save and record_feedback(request["scope"], category, detail)
    except (OSError, ValueError):
        recorded = False
    receipt = "小璟已在此记录您的反馈。" if recorded else "小璟已了解您的反馈。"
    return prefix + receipt + f"若需现场处理，请致电前台 {FRONT_DESK}，由工作人员协助。"


def general_reply(question, greeting):
    cleaned = question.casefold().strip(" ，。！？!?😊")
    if cleaned in {"你好", "您好", "在吗", "早上好", "晚上好", "hello", "hi", ""}:
        return greeting
    if cleaned in {"谢谢", "谢谢你", "多谢", "再见", "拜拜", "thanks"}:
        return "承蒙客官垂询。若还有住宿或老门东游玩方面的问题，随时再问小璟。"
    return "客官，小璟可以帮您了解客房、会员、早餐、停车、周边游玩或预订咨询。您想先问哪一项？"
