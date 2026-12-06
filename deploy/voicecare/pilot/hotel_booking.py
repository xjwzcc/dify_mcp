"""Booking intake and an explicitly configured, read-only MCP availability adapter."""

import asyncio
from datetime import date, timedelta
import json
import os
import re
from urllib.parse import urlsplit

from hotel_service import FRONT_DESK, write_session
from hotel_settings import render

DATE = re.compile(r"(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?|(\d{1,2})月(\d{1,2})[日号]?|今天|明天|后天")
NUMBERS = {"一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6}
OUT = re.compile(r"(离店|退房|住到|住至|到|至|~|～|—)\s*$")
IN = re.compile(r"(入住|到店|从)\s*$")


def number(value):
    return int(value) if value.isdigit() else NUMBERS[value]


def booking_details(question, previous, today, *, max_guests=6):
    state = {name: previous[name] for name in ("check_in", "check_out", "guests") if name in previous}
    dates = list(DATE.finditer(question))
    try:
        for idx, match in enumerate(dates):
            year, month, day, local_month, local_day = match.groups()
            if year:
                parsed = date(int(year), int(month), int(day))
            elif local_month:
                parsed = date(today.year, int(local_month), int(local_day))
                if parsed < today and today.month == 12 and int(local_month) == 1:
                    parsed = parsed.replace(year=today.year + 1)
            else:
                parsed = today + timedelta(days=("今天", "明天", "后天").index(match[0]))
            prefix = question[max(0, match.start() - 5):match.start()]
            suffix = question[match.end():match.end() + 5].lstrip()
            if IN.search(prefix):
                field = "check_in"
            elif OUT.search(prefix) or suffix.startswith(("退房", "离店")) or idx == 1:
                field = "check_out"
            elif suffix.startswith(("入住", "到店")):
                field = "check_in"
            else:
                field = previous.get("next_field") if len(dates) == 1 else "check_in"
                if field not in {"check_in", "check_out"}:
                    field = "check_in"
            state[field] = parsed.isoformat()
        if match := re.search(r"([1-6一二两三四五六])\s*晚", question):
            if state.get("check_in"):
                state["check_out"] = (date.fromisoformat(state["check_in"]) + timedelta(days=number(match[1]))).isoformat()
    except ValueError:
        return state, "日期格式有误，请提供有效的入住、离店日期。"

    people = re.search(r"(?<!\d)(\d{1,2}|[一二两三四五六])\s*(?:位|人|个成人|名成人|个大人)", question)
    if people:
        guests = number(people[1])
        if not 1 <= guests <= max_guests:
            state.pop("guests", None)
            return state, f"请提供 1 至 {max_guests} 位入住人数。"
        state["guests"] = guests
    if state.get("guests", 1) > max_guests:
        state.pop("guests")
        return state, f"请提供 1 至 {max_guests} 位入住人数。"
    if state.get("check_in") and date.fromisoformat(state["check_in"]) < today:
        state.pop("check_in")
        return state, "入住日期需要是今天或之后，请重新告知入住日期。"
    if state.get("check_in") and state.get("check_out") and state["check_out"] <= state["check_in"]:
        state.pop("check_out")
        state["next_field"] = "check_out"
        return state, "离店日期需晚于入住日期，请重新告知离店日期。"
    return state, None


def safe_mcp_url():
    raw = os.environ.get("HOTEL_BOOKING_MCP_URL", "")
    hostname = os.environ.get("HOTEL_BOOKING_MCP_HOST", "").casefold()
    parts = urlsplit(raw)
    if not hostname or parts.scheme != "https" or parts.hostname != hostname or parts.username or parts.password or parts.query or parts.fragment:
        return None
    return raw


async def availability(state):
    """Only list/execute the known availability tool. Never issue a reservation write."""
    url = safe_mcp_url()
    if not url:
        return None
    from mcp import ClientSession
    from mcp.client.sse import sse_client

    headers = {}
    if key := os.environ.get("HOTEL_BOOKING_API_KEY"):
        headers["Authorization"] = f"Bearer {key}"
    aliases = {
        "check_in": ("checkInDate", "arrivalDate", "startDate", "check_in", "check_in_date"),
        "check_out": ("checkOutDate", "departureDate", "endDate", "check_out", "check_out_date"),
        "guests": ("guestCount", "guests", "adultCount", "adults"),
    }
    async with asyncio.timeout(12):
        async with sse_client(url, headers=headers) as (incoming, outgoing):
            async with ClientSession(incoming, outgoing) as client:
                await client.initialize()
                tools = await client.list_tools()
                tool = next((item for item in tools.tools if item.name == "getAvailableRoomsByDate"), None)
                if not tool:
                    return None
                names = tool.inputSchema.get("properties", {})
                params = {}
                for field, known in aliases.items():
                    if match := next((name for name in known if name in names), None):
                        params[match] = state[field]
                    elif field != "guests":
                        return None
                if any(name not in params for name in tool.inputSchema.get("required", [])):
                    return None
                result = await client.call_tool(tool.name, params)
                if result.isError:
                    return None
                payload = result.structuredContent
                if not payload:
                    text = next((part.text for part in result.content if part.type == "text"), "")
                    payload = json.loads(text) if text else None
                return format_rooms(payload)


def format_rooms(payload):
    if not isinstance(payload, (dict, list)):
        return None
    rooms = payload if isinstance(payload, list) else payload.get("rooms")
    if not isinstance(rooms, list):
        return None
    if not rooms:
        return []
    cleaned = []
    for room in rooms[:3]:
        if not isinstance(room, dict):
            continue
        name = room.get("roomName") or room.get("name")
        price = room.get("price")
        if isinstance(name, str) and name.strip():
            line = name.strip()[:60]
            if type(price) in (int, float) and 0 <= price < 100_000:
                line += f"（查询价 ¥{price:g}，以酒店确认为准）"
            cleaned.append(line)
    return cleaned or None


async def booking_reply(request, scope, previous, today, *, settings=None):
    options = settings or {}
    fields = {"phone": FRONT_DESK} | request.get("profile", {})

    def phrase(key, default, **values):
        return render(options.get(key, default), **(fields | values))

    question = request["question"]
    if re.search(r"取消订单|改订|更改预订|确认预订", question):
        return phrase("handoff_text", "如需确认、修改或取消预订，请致电酒店前台 {{phone}}，由专人为您办理。")
    if re.search(r"不用了|先不订|不预订", question):
        write_session(scope, {"pending": False})
        return phrase("cancel_text", "好，已结束本次预订咨询。")
    details, error = booking_details(question, previous, today, max_guests=options.get("max_guests", 6))
    missing = [(key, label) for key, label in (
        ("check_in", "入住日期"), ("check_out", "离店日期"), ("guests", "入住人数"),
    ) if key not in details]
    if error or missing:
        write_session(scope, details | {"pending": True, "next_field": missing[0][0] if missing else ""})
        if error:
            return phrase("invalid_text", "{{error}}", error=error)
        return phrase("ask_text", "客官，请告诉小璟{{missing}}。", missing="和".join(label for _, label in missing[:2]))
    write_session(scope, {"pending": False})
    try:
        rooms = await availability(details) if options.get("live_query", True) else None
    except Exception:  # Treat provider/network/schema failure as unavailable without exposing its internals.
        rooms = None
    summary = phrase("summary_text", "已确认您的咨询条件：{{check_in}} 入住，{{check_out}} 离店，{{guests}} 位。", **details)
    if rooms is None:
        return summary + phrase("unavailable_text", "当前无法确认实时房态和房价，请致电酒店前台 {{phone}} 办理。")
    if not rooms:
        return summary + phrase("empty_text", "本次没有查到可用房型，可调整日期后重试。")
    return summary + phrase("rooms_text", "\n查询到的房型：{{rooms}}。确认预订请致电前台 {{phone}}。", rooms="、".join(rooms))
