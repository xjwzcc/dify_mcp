import httpx
from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MessageTextInput, Output
from lfx.schema.message import Message

from agent_tools import map_reply


class VoiceCareMap(Component):
    display_name = "VoiceCare 地图查询"
    description = "生成高德地图搜索链接，可设置搜索城市和是否显示地名坐标。"
    icon = "MapPin"
    name = "VoiceCareMap"

    inputs = [
        HandleInput(name="request", display_name="地图请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="city", display_name="地图搜索城市", value="", info="留空则由高德搜索地点名称。"),
        BoolInput(name="coordinates", display_name="显示城市坐标", value=True),
    ]
    outputs = [Output(name="answer", display_name="地图回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        async with httpx.AsyncClient(timeout=httpx.Timeout(6.0, connect=3.5)) as client:
            return Message(text=await map_reply(
                client, request, city=self.city.strip(), coordinates=self.coordinates,
            ))
