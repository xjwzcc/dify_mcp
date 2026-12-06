import httpx
from lfx.custom import Component
from lfx.io import HandleInput, MessageTextInput, MultilineInput, Output
from lfx.schema.message import Message

from agent_tools import weather_reply
from hotel_settings import render


class VoiceCareEditableHotelWeather(Component):
    display_name = "小璟 · 天气查询"
    description = "通过 Open-Meteo 查询天气，可改默认城市和查询结果话术。默认城市留空时会请用户补充。"
    icon = "CloudSun"
    name = "VoiceCareEditableHotelWeather"

    inputs = [
        HandleInput(name="request", display_name="天气请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="default_city", display_name="默认城市", value="南京"),
        MultilineInput(name="forecast_text", display_name="预报话术",
                       value="{{city}}当地{{day}}（{{date}}）预计{{status}}，{{low}}～{{high}}℃。{{rain}}{{current}} 数据来源 {{source}}。",
                       info="可用 {{city}}、{{day}}、{{date}}、{{status}}、{{low}}、{{high}}、{{rain}}、{{current}}、{{source}}。"),
        MultilineInput(name="missing_city", display_name="缺少城市的话术", value="请告诉我想查哪个城市，例如“杭州明天会下雨吗？”"),
        MultilineInput(name="unsupported", display_name="日期超出范围的话术", value="目前可以查今天、明天或后天的天气。你想查哪个城市、哪一天？"),
        MultilineInput(name="unavailable", display_name="查询失败的话术", value="暂未查到可靠的天气数据，请确认城市名称或稍后再试。"),
    ]
    outputs = [Output(name="answer", display_name="天气回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        if not request["place"] and self.default_city.strip():
            request = request | {"place": self.default_city.strip()}
        async with httpx.AsyncClient(timeout=httpx.Timeout(6.0, connect=3.5)) as client:
            answer = await weather_reply(
                client, request, missing_city=self.missing_city, unsupported=self.unsupported,
                unavailable=self.unavailable, format_forecast=lambda **fields: render(self.forecast_text, **fields),
            )
        return Message(text=answer)
