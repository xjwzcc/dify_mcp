"""Intent routing for VoiceCare's approved tools."""

import re
import unicodedata

WEATHER_TERMS = r"天气预报|天气|气温|温度|会不会下雨|会下雨|下雨|下雪|多少度|冷不冷|热不热"
DATE_TERMS = r"日期|几月几[号日]|几号|星期几|周几|礼拜几|哪一天|哪天|几月|哪一年|今年(?:是)?哪年"
MAP_TERMS = r"地图|导航|定位|经纬度|坐标|在(?:哪[里儿]?|什么地方)|(?:哪[里儿]|什么地方)(?:有|能找到)"
DAY_OFFSETS = {"昨天": -1, "昨日": -1, "今天": 0, "今日": 0, "明天": 1, "明日": 1, "后天": 2, "大后天": 3, "前天": -2}
DAY_TERMS = "|".join(DAY_OFFSETS)
EXPLICIT_DAY = r"(?:\d{4}[-年/]\d|\d{1,2}月\d{1,2}|\d{1,2}[号日]|下周|下星期|上周|上星期|下个?月|上个?月|(?:周|星期|礼拜)[一二三四五六日天1-7]|后天之后|未来\s*[四五六七八九十4-9])"
SERVICE_TERMS = r"退款|退货|售后|网购|包裹|快递|订单|发货|物流|取件码"
EDGE_MARKS = " ，,。！？!?、：:的"


def location(query, terms):
    query = re.sub(terms, " ", query)
    query = re.sub(r"(?:请问|请帮我|帮我|我想(?:知道|查)|我想|查一下|查询|查查|看一下|看看|想查)", " ", query)
    query = re.sub(r"(?:是怎么样|怎么样|如何|什么情况|预报|情况|一下|的是|吗|呢|吧)+$", "", query.strip(EDGE_MARKS))
    query = re.sub(r"^(?:一下|查|找|去|到|的|在)\s*", "", query.strip(EDGE_MARKS))
    return " ".join(query.split()).strip(EDGE_MARKS)


def detect_intent(question, *, preferred=None, extra_term=None):
    query = unicodedata.normalize("NFKC", question).strip(EDGE_MARKS)
    day = re.search(DAY_TERMS, query)
    request = {"question": question, "offset": DAY_OFFSETS[day[0]] if day else 0}
    if preferred == "weather" or (preferred is None and re.search(WEATHER_TERMS, query)):
        place = re.sub(rf"{EXPLICIT_DAY}|{DAY_TERMS}|现在|此刻|目前|当地|白天|晚上|早上|下午", " ", query)
        if extra_term:
            place = re.sub(re.escape(extra_term), " ", place, flags=re.I)
        return request | {
            "intent": "weather", "place": location(place, WEATHER_TERMS + r"|会不会|怎么样|如何"),
            "unsupported_date": bool(re.search(EXPLICIT_DAY, query) or request["offset"] not in (0, 1, 2)),
        }
    if preferred == "map" or (preferred is None and (
        re.search(r"地图|导航|定位|经纬度|坐标", query)
        or (re.search(MAP_TERMS, query) and not re.search(SERVICE_TERMS, query))
    )):
        place = re.sub(r"(?:在)?地图(?:上|里)?(?:找|搜索|查)?|(?:怎么|如何)(?:走|去|到)|(?:怎么|怎样)走$|(?:的)?位置$", " ", query)
        if extra_term:
            place = re.sub(re.escape(extra_term), " ", place, flags=re.I)
        return request | {"intent": "map", "place": location(place, MAP_TERMS)}
    if preferred == "date" or (re.search(DATE_TERMS, query) and not re.search(SERVICE_TERMS, query)):
        return request | {"intent": "date", "unsupported_date": bool(re.search(EXPLICIT_DAY, query))}
    if query.casefold() in {"你好", "您好", "hi", "hello", "嗨", "哈喽", "在吗"}:
        return request | {"intent": "greeting"}
    if re.fullmatch(r"好的?[，,\s]*谢谢(?:你|您)?|谢谢(?:你|您)?|多谢|感谢(?:你|您)?|thanks|thank you", query.casefold()):
        return request | {"intent": "thanks"}
    if re.search(r"我要投诉|我要找人工|转人工|人工客服|太差了|气死我了", query):
        return request | {"intent": "support"}
    return request | {"intent": "faq"}



def literal_words(value):
    """Split editor-entered keywords without evaluating user-written patterns."""
    return tuple(word for term in re.split(r"[,，\n]", value or "") if (word := term.strip()))
