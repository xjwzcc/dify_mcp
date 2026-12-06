"""Hotel-area guidance using approved knowledge and Amap's fixed public endpoints."""

import re
from urllib.parse import urlencode

import httpx

from hotel_service import ADDRESS, HOTEL, search_library
from hotel_settings import keyword_match, render

AMAP = "https://restapi.amap.com"
HOTEL_LOCATION = "118.78323,32.01275"
CATEGORIES = (
    (r"咖啡", "咖啡馆", "050500"), (r"小吃|南京特色|金陵菜", "老门东小吃", "050000"),
    (r"好吃|美食|吃饭|餐厅|餐饮|餐馆", "餐厅", "050000"),
    (r"地铁", "地铁站", "150500"), (r"停车", "停车场", "150900"),
    (r"便利店|购物|超市", "便利店", "060200"),
)


def parse_surroundings(question, *, default_mode="car", aliases="", default_keyword="景点"):
    mode = "walk" if re.search(r"步行|走路", question) else "bus" if re.search(r"公交|地铁", question) else default_mode
    destination = re.search(r"(?:怎么去|如何去|导航到|去往|去|到)\s*(.+?)(?:\s*(?:怎么走|需要多久|有多远|的路线|多远|多久|怎么去|怎么坐车|怎么乘车|吗|呢))?[。？?!！]*$", question)
    if not destination:
        destination = re.search(r"([^ ，。？?!！]{2,26})(?:怎么去|怎么走|有多远|多远|多久)[。？?!！]*$", question)
    if destination:
        name = re.sub(r"(?:想去|酒店|\s)+$", "", destination[1]).strip()
        if len(name) > 1 and len(name) <= 65:
            return mode, name, None
    if alias := keyword_match(question, aliases)[0]:
        return None, alias, None
    for pattern, name, kind in CATEGORIES:
        if re.search(pattern, question):
            return None, name, kind
    return None, default_keyword, "110000" if default_keyword == "景点" else None


async def amap(client, path, key, **params):
    response = await client.get(AMAP + path, params=params | {"key": key})
    response.raise_for_status()
    data = response.json()
    if data.get("status") != "1":
        raise ValueError("Amap lookup failed")
    return data


def map_search(keyword, city="南京"):
    return "https://uri.amap.com/search?" + urlencode({
        "keyword": keyword, "city": city, "view": "map", "callnative": "0", "src": "VoiceCare",
    })


async def surroundings_reply(request, location, radius, key=None, *, settings=None):
    options = settings or {}
    city = options.get("city", "南京")
    area = options.get("area", "老门东")
    profile = {"address": ADDRESS, "hotel": HOTEL} | request.get("profile", {})
    query = request["lookup"]
    mode, keyword, kind = parse_surroundings(
        query, default_mode=options.get("default_mode", "car"), aliases=options.get("aliases", ""),
        default_keyword=options.get("default_keyword", "景点"),
    )
    items = search_library("nearby", query, 3) if options.get("include_knowledge", True) else []
    sections = [f"{text}\n来源：{title}" for title, text in items]
    if key:
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(5.0, connect=3.5)) as client:
                if mode is None:
                    result = await amap(client, "/v3/place/around", key, location=location, radius=radius,
                                        keywords=keyword, sortrule="distance", offset=3, page=1,
                                        **({"types": kind} if kind else {}))
                    for point in result.get("pois", [])[:3]:
                        if not isinstance(point.get("name"), str):
                            continue
                        raw_distance = str(point.get("distance", ""))
                        distance = f" · 距酒店约 {int(raw_distance)} 米" if raw_distance.isdecimal() else ""
                        sections.append(point["name"] + distance + "（高德地图）")
                else:
                    result = await amap(client, "/v3/place/text", key, keywords=keyword,
                                        city=city, citylimit="true", offset=2)
                    if poi := next((entry for entry in result.get("pois", []) if entry.get("location")), None):
                        pos = poi["location"]
                        link = "https://uri.amap.com/navigation?" + urlencode({
                            "from": location + "," + profile["hotel"], "to": pos + "," + poi["name"],
                            "mode": mode, "callnative": "0", "src": "VoiceCare",
                        })
                        paths = {"walk": "/v3/direction/walking", "car": "/v3/direction/driving",
                                 "bus": "/v3/direction/transit/integrated"}
                        data = await amap(client, paths[mode], key, origin=location, destination=pos,
                                          **({"city": options.get("transit_city", "025")} if mode == "bus" else {}))
                        routes = data.get("route", {}).get("transits" if mode == "bus" else "paths", [])
                        if routes:
                            path = routes[0]
                            meters, seconds = float(path["distance"]), float(path["duration"])
                            sections.append(f"从酒店出发，至{poi['name']}约 {meters / 1000:.1f} 公里、"
                                            f"{round(seconds / 60)} 分钟（高德地图估算）。")
                        sections.append(render(options.get("link_text", "高德地图路线：{{url}}"),
                                               url=link, keyword=keyword, city=city, **profile))
                        return "\n\n".join(sections)
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            pass
    if mode:
        pattern = options.get("route_text", "酒店出发地点：{{address}}。可在高德地图搜索{{keyword}}并查看实时路线：{{url}}")
        search_term = keyword
    else:
        pattern = options.get("place_text", "高德地图搜索酒店附近的{{keyword}}：{{url}}")
        search_term = f"{area} {keyword}" if area and area not in keyword else keyword
    sections.append(render(pattern, url=map_search(search_term, city), keyword=keyword, city=city, **profile))
    return "\n\n".join(sections)
