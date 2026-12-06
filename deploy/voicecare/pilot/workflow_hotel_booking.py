from lfx.custom import Component
from lfx.io import HandleInput, Output
from lfx.schema.message import Message

from datetime import datetime

from hotel_booking import booking_reply
from hotel_service import CHINA


class VoiceCareHotelBooking(Component):
    display_name = "小璟 · 客房预订咨询"
    description = "按轮次确认日期和人数。可对接已配置的 MCP 房态查询。"
    icon = "CalendarCheck"
    name = "VoiceCareHotelBooking"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        now = datetime.now(CHINA).date()
        return Message(text=await booking_reply(request, request["scope"], request["booking"], now))
