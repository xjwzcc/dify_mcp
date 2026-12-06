"""Text settings shared by the approved hotel components."""

import re
import unicodedata

from agent_intents import literal_words


def normalized(text):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text)).casefold()


def keyword_rows(text):
    for row in (text or "").splitlines():
        name, colon, words = row.replace("：", ":", 1).partition(":")
        if colon and name.strip():
            yield name.strip(), literal_words(words.replace("、", ","))


def keyword_match(question, rows, labels=None):
    query = normalized(question)
    for name, words in keyword_rows(rows):
        if labels is not None and name not in labels:
            continue
        for word in words:
            if normalized(word) in query:
                return name, unicodedata.normalize("NFKC", word)
    return None, None


def render(template, **fields):
    """Replace named placeholders with plain text without evaluating the template."""
    return re.sub(r"\{\{\s*([a-z_]+)\s*\}\}", lambda match: str(fields.get(match[1], match[0])), template or "")


def evidence_text(hits):
    return "\n\n".join(f"{content}\n来源：{title}" for title, content in hits)


ROUTES = {
    "基础信息": ("knowledge", "hotel"), "会员": ("knowledge", "member"), "客房": ("knowledge", "room"),
    "预订": ("booking", "booking"), "投诉": ("feedback", "feedback"), "周边": ("nearby", "nearby"),
    "天气": ("weather", "weather"), "时间": ("time", "time"), "其他": ("general", "general"),
}
RULES = """投诉：投诉，反馈，卫生差，不干净，太吵，噪音，坏了，漏水
预订：预订，订房，房态，房价，空房，有房吗，取消订单
天气：天气，会下雨，气温，多少度，下雪
时间：日期，今天几号，星期几，周几，现在几点，当前时间
周边：附近，周边，美食，怎么去，怎么走，路线，导航，地图，景点，多远
会员：会员，积分，权益
客房：房型，套房，大床，双床，客房介绍，房间介绍
基础信息：早餐，停车，前台电话，联系方式，酒店地址，押金，行李，发票"""
