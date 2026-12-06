"""Hotel-area guidance using approved knowledge and Amap's fixed public endpoints."""

import os
import re
from urllib.parse import urlencode

import httpx

from hotel_service import ADDRESS, HOTEL, FRONT_DESK, search_library

AMAP = "https://restapi.amap.com"
HOTEL_LOCATION = "118.78323,32.01275"
CATEGORIES = (
    (r"咖啡", "咖啡馆", "050500"), (r"小吃|南京特色|金陵菜", "老门东小吃", "050000"),
    (r"好吃|美食|吃饭|餐厅|餐饮|餐馆", "餐厅", "050000"),
    (r"地铁", "地铁站", "150500"), (r"停车", "停车场", "150900"),
    (r"便利店|购物|超市", "便利店", "060200"),
)


def parse_surroundings(question):
    mode = "walk" if re.search(r"步行|走路", question) else "bus" if re.search(r"公交|地铁", question) else "car"
    destination = re.search(r"(?:怎么去|如何去|导航到|去往|去|到)\s*(.+?)(?:\s*(?:怎么走|需要多久|有多远|的路线|多远|多久|怎么去|怎么坐车|怎么乘车|吗|呢))?[。？?!！]*$", question)
    if not destination:
        destination = re.search(r"([^ ，。？?!！]{2,26})(?:怎么去|怎么走|有多远|多远|多久)[。？?!！]*$", question)
    if destination:
        name = re.sub(r"(?:想去|酒店|\s)+$", "", destination[1]).strip()
        if len(name) > 1 and len(name) <= 65:
            return mode, name, None
    for pattern, name, kind in CATEGORIES:
        if re.search(pattern, question):
            return None, name, kind
    return None, "景点", "110000"


async def amap(client, path, key, **params):
    response = await client.get(AMAP + path, params=params | {"key": key})
    response.raise_for_status()
    data = response.json()
    if data.get("status") != "1":
        raise ValueError("Amap lookup failed")
    return data


def map_search(keyword):
    return "https://uri.amap.com/search?" + urlencode({
        "keyword": keyword, "city": "南京", "view": "map", "callnative": "0", "src": "VoiceCare",
    })


async def surroundings_reply(request, location, radius, key=None):
    query = request["lookup"]
    mode, keyword, kind = parse_surroundings(query)
    items = search_library("nearby", query, 3)
    sections = [f"{text}\n来源：{title}" for title, text in items]
    if key:
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(5.0, connect=3.5)) as client:
                if mode is None:
                    result = await amap(client, "/v3/place/around", key, location=location, radius=radius,
                                        keywords=keyword, types=kind, sortrule="distance", offset=3, page=1)
                    for point in result.get("pois", [])[:3]:
                        if not isinstance(point.get("name"), str):
                            continue
                        raw_distance = str(point.get("distance", ""))
                        distance = f" · 距酒店约 {int(raw_distance)} 米" if raw_distance.isdecimal() else ""
                        sections.append(point["name"] + distance + "（高德地图）")
                else:
                    result = await amap(client, "/v3/place/text", key, keywords=keyword,
                                        city="南京", citylimit="true", offset=2)
                    if poi := next((entry for entry in result.get("pois", []) if entry.get("location")), None):
                        pos = poi["location"]
                        link = "https://uri.amap.com/navigation?" + urlencode({
                            "from": location + "," + HOTEL, "to": pos + "," + poi["name"],
                            "mode": mode, "callnative": "0", "src": "VoiceCare",
                        })
                        paths = {"walk": "/v3/direction/walking", "car": "/v3/direction/driving",
                                 "bus": "/v3/direction/transit/integrated"}
                        data = await amap(client, paths[mode], key, origin=location, destination=pos,
                                          **({"city": "025"} if mode == "bus" else {}))
                        routes = data.get("route", {}).get("transits" if mode == "bus" else "paths", [])
                        if routes:
                            path = routes[0]
                            meters, seconds = float(path["distance"]), float(path["duration"])
                            sections.append(f"从酒店出发，至{poi['name']}约 {meters / 1000:.1f} 公里、"
                                            f"{round(seconds / 60)} 分钟（高德地图估算）。")
                        sections.append(f"高德地图路线：{link}")
                        return "\n\n".join(sections)
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            pass
    if mode:
        sections.append(f"酒店出发地点：{ADDRESS}。可在高德地图搜索{keyword}并查看实时路线：{map_search(keyword)}")
    else:
        search_term = keyword if "老门东" in keyword else "老门东 " + keyword
        sections.append(f"高德地图搜索酒店附近的{keyword}：{map_search(search_term)}")
    return "\n\n".join(sections)
