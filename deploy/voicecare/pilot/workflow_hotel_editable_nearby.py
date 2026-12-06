import os

from lfx.custom import Component
from lfx.io import BoolInput, DropdownInput, HandleInput, IntInput, MessageTextInput, MultilineInput, Output
from lfx.schema.message import Message

from hotel_surroundings import HOTEL_LOCATION, surroundings_reply


class VoiceCareEditableHotelNearby(Component):
    display_name = "小璟 · 酒店周边与路线"
    description = "可改地图搜索城市、片区、路线和常用地点，自选是否查询高德地图 API 和周边知识库。"
    icon = "Map"
    name = "VoiceCareEditableHotelNearby"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="location", display_name="酒店经纬度（经度在前）", value=HOTEL_LOCATION),
        IntInput(name="radius", display_name="周边搜索半径（米）", value=3000, info="高德 API 搜索使用，允许 100 至 10000 米。"),
        MessageTextInput(name="city", display_name="地图搜索城市", value="南京"),
        MessageTextInput(name="area", display_name="地图搜索片区", value="老门东"),
        MessageTextInput(name="transit_city", display_name="高德公共交通查询城市代码", value="025"),
        DropdownInput(name="travel", display_name="默认出行方式", options=["驾车", "步行", "公共交通"], value="驾车"),
        BoolInput(name="include_knowledge", display_name="显示周边知识库结果", value=True),
        BoolInput(name="use_amap", display_name="查询高德地图 API", value=True,
                  info="需要服务端提供高德凭据。无凭据时展示地图搜索入口。"),
        MessageTextInput(name="default_keyword", display_name="默认搜索地点类型", value="景点"),
        MultilineInput(name="aliases", display_name="常用地点关键词", value="",
                       info="每行填「地图搜索词：用户说法1，用户说法2」，例如「书店：买书，读书」。优先于内置地点分类。"),
        MultilineInput(name="route_text", display_name="路线入口话术",
                       value="酒店出发地点：{{address}}。可在高德地图搜索{{keyword}}并查看实时路线：{{url}}"),
        MultilineInput(name="place_text", display_name="地点搜索入口话术",
                       value="高德地图搜索酒店附近的{{keyword}}：{{url}}",
                       info="可用 {{address}}、{{keyword}}、{{url}}、{{city}}、{{hotel}}。"),
        MultilineInput(name="link_text", display_name="已查到路线话术", value="高德地图路线：{{url}}"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        radius = max(100, min(10000, self.radius))
        settings = {name: getattr(self, name) for name in (
            "city", "area", "transit_city", "include_knowledge", "default_keyword", "aliases",
            "route_text", "place_text", "link_text",
        )}
        settings["default_mode"] = {"驾车": "car", "步行": "walk", "公共交通": "bus"}[self.travel]
        key = os.environ.get("AMAP_API_KEY") if self.use_amap else None
        return Message(text=await surroundings_reply(request, self.location, radius, key, settings=settings))
