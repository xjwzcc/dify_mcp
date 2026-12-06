import httpx
from lfx.custom import Component
from lfx.io import HandleInput, MessageTextInput, Output
from lfx.schema.message import Message

from agent_tools import weather_reply


class VoiceCareWeather(Component):
    display_name = "VoiceCare 天气查询"
    description = "查询城市的天气预报。默认城市留空时，会请用户补充地点。"
    icon = "CloudSun"
    name = "VoiceCareWeather"

    inputs = [
        HandleInput(name="request", display_name="天气请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="default_city", display_name="默认城市", value=""),
    ]
    outputs = [Output(name="answer", display_name="天气回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        if not request["place"] and self.default_city.strip():
            request = request | {"place": self.default_city.strip()}
        async with httpx.AsyncClient(timeout=httpx.Timeout(6.0, connect=3.5)) as client:
            return Message(text=await weather_reply(client, request))
