import os

from lfx.custom import Component
from lfx.io import HandleInput, IntInput, MessageTextInput, Output
from lfx.schema.message import Message

from hotel_surroundings import HOTEL_LOCATION, surroundings_reply


class VoiceCareHotelNearby(Component):
    display_name = "小璟 · 酒店周边与路线"
    description = "优先使用周边知识库，高德提供地点搜索和路线入口。"
    icon = "Map"
    name = "VoiceCareHotelNearby"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="location", display_name="酒店经纬度（经度在前）", value=HOTEL_LOCATION),
        IntInput(name="radius", display_name="周边搜索半径（米）", value=3000),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        radius = max(100, min(10000, self.radius))
        return Message(text=await surroundings_reply(request, self.location, radius, os.environ.get("AMAP_API_KEY")))
