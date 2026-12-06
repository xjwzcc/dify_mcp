"""Read-only date, weather and map tools used by the customer-service workflow."""

from datetime import datetime, timedelta
import re
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

import httpx

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AMAP_URL = "https://uri.amap.com/search"
WEEKDAYS = "一二三四五六日"
DAY_LABELS = {-2: "前天", -1: "昨天", 0: "今天", 1: "明天", 2: "后天", 3: "大后天"}
WEATHER_NAMES = {
    0: "晴", 1: "大致晴朗", 2: "局部多云", 3: "阴", 45: "雾", 48: "雾凇",
    51: "小毛毛雨", 53: "毛毛雨", 55: "大毛毛雨", 56: "轻微冻毛毛雨", 57: "冻毛毛雨",
    61: "小雨", 63: "中雨", 65: "大雨", 66: "小冻雨", 67: "大冻雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "雪粒",
    80: "小阵雨", 81: "中阵雨", 82: "强阵雨", 85: "小阵雪", 86: "强阵雪",
    95: "雷阵雨", 96: "雷阵雨伴小冰雹", 99: "雷阵雨伴大冰雹",
}


def date_reply(request, now=None, *, zone="Asia/Shanghai", label="北京时间"):
    if request.get("unsupported_date"):
        return f"可以查询今天、前天、昨天、明天、后天或大后天的{label}日期。你想查哪一天？"
    offset = request["offset"]
    timezone = ZoneInfo(zone)
    today = (now.astimezone(timezone) if now else datetime.now(timezone)).date()
    day = today + timedelta(days=offset)
    return f"{label}{DAY_LABELS[offset]}是 {day:%Y-%m-%d}，星期{WEEKDAYS[day.weekday()]}。"


def comparable(place):
    return re.sub(r"(?:特别行政区|自治区|省|市)$", "", place.casefold().strip())


async def data_from(client, url, parameters):
    result = await client.get(url, params=parameters)
    result.raise_for_status()
    return result.json()


async def find_place(client, place):
    language = "en" if place.isascii() else "zh"
    entries = (await data_from(client, GEOCODING_URL, {"name": place, "count": 10, "language": language})).get("results", [])
    exact = [entry for entry in entries if comparable(entry["name"]) == comparable(place)]
    capitals = [entry for entry in exact if entry.get("feature_code") == "PPLC"]
    regional_capitals = [entry for entry in exact if entry.get("feature_code") == "PPLA"]
    matches = capitals or regional_capitals or exact
    if len(matches) == 1:
        return matches[0]
    return None


def place_label(place):
    regions = [place["name"]]
    for key in ("admin1", "country"):
        value = place.get(key)
        if value and all(comparable(region) != comparable(value) for region in regions):
            regions.append(value)
    details = "、".join(regions[1:])
    return f"{regions[0]}（{details}）" if details else regions[0]


async def weather_reply(client, request, *, missing_city=None, unsupported=None, unavailable=None, format_forecast=None):
    if request["unsupported_date"]:
        return unsupported if unsupported is not None else "目前可以查今天、明天或后天的天气。你想查哪个城市、哪一天？"
    name = request["place"]
    if len(name) < 2 or len(name) > 80:
        return missing_city if missing_city is not None else "请告诉我想查哪个城市，例如“杭州明天会下雨吗？”"
    try:
        place = await find_place(client, comparable(name))
        if place is None:
            return unavailable if unavailable is not None else f"暂时无法唯一定位“{name}”。请确认城市名称，或换用英文全名再试。"
        forecast = await data_from(client, FORECAST_URL, {
            "latitude": place["latitude"], "longitude": place["longitude"], "timezone": "auto",
            "current": "temperature_2m",
            "daily": "weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max",
            "forecast_days": 3,
        })
        day = request["offset"]
        daily = forecast["daily"]
        status = WEATHER_NAMES.get(daily["weather_code"][day], "天气状况暂无")
        low, high = daily["temperature_2m_min"][day], daily["temperature_2m_max"][day]
        if low is None or high is None:
            return unavailable if unavailable is not None else "天气服务暂时没有该城市的气温数据，请稍后再试。"
        rain = daily["precipitation_probability_max"][day]
        if format_forecast:
            current = (forecast.get("current") or {}).get("temperature_2m") if day == 0 else None
            return format_forecast(
                city=place_label(place), day=DAY_LABELS[day], date=daily["time"][day], status=status,
                low=f"{low:g}", high=f"{high:g}", rain=f"降水概率最高 {rain}%。" if rain is not None else "",
                current=f"当前气温约 {current:g}℃。" if current is not None else "", source="Open-Meteo",
            )
        answer = (f"{place_label(place)}当地 {DAY_LABELS[day]}（{daily['time'][day]}）"
                  f"预计{status}，{low:g}～{high:g}℃")
        answer += f"，最高降水概率 {rain}%。" if rain is not None else "。"
        if day == 0 and (current := forecast.get("current")) and current.get("temperature_2m") is not None:
            answer += f" 当前气温约 {current['temperature_2m']:g}℃。"
        return f"{answer} 数据来源 Open-Meteo。"
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, TimeoutError):
        return unavailable if unavailable is not None else "天气服务暂时无法返回数据，请稍后再试。"


async def map_reply(client, request, *, city="", coordinates=True):
    name = request["place"]
    if not name or len(name) > 80:
        return "请告诉我想查的地点，例如“地图查杭州”或“地图查北京故宫”。"
    fields = {"keyword": name, "view": "map", "callnative": "0", "src": "VoiceCare"}
    if city:
        fields["city"] = city
    search = AMAP_URL + "?" + urlencode(fields)
    try:
        place = await find_place(client, comparable(name)) if coordinates else None
        if place is not None:
            return (f"{place_label(place)}，纬度 {place['latitude']:.4f}、经度 {place['longitude']:.4f}"
                    f"（WGS84，Open-Meteo 地名库）。\n高德地图搜索 {name}：{search}")
    except (httpx.HTTPError, KeyError, TypeError, ValueError, TimeoutError):
        pass
    return f"可以打开高德地图搜索“{name}”，查看位置和附近结果：{search}"
