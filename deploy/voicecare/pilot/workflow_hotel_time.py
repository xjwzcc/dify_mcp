from lfx.custom import Component
from lfx.io import HandleInput, Output
from lfx.schema.message import Message

from datetime import datetime

from agent_tools import date_reply
from hotel_service import CHINA


class VoiceCareHotelClock(Component):
    display_name = "小璟 · 北京时间"
    description = "从服务运行时获取日期、星期和当前时间。"
    icon = "Clock"
    name = "VoiceCareHotelClock"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        if "几点" in request["question"] or "现在是什么时间" in request["question"]:
            return Message(text=f"北京时间现在是 {datetime.now(CHINA):%H:%M}。")
        return Message(text=date_reply(request))
