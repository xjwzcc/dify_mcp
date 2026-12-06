from lfx.custom import Component
from lfx.io import DropdownInput, HandleInput, Output
from lfx.schema.message import Message

from agent_tools import date_reply

TIMEZONES = {"北京时间": "Asia/Shanghai", "东京时间": "Asia/Tokyo", "世界协调时间": "UTC"}


class VoiceCareDate(Component):
    display_name = "VoiceCare 日期查询"
    description = "按所选时区回答日期和星期。"
    icon = "CalendarDays"
    name = "VoiceCareDate"

    inputs = [
        HandleInput(name="request", display_name="日期请求", input_types=["Data", "JSON"], required=True),
        DropdownInput(name="timezone", display_name="时区", value="北京时间", options=list(TIMEZONES)),
    ]
    outputs = [Output(name="answer", display_name="日期回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        timezone = self.timezone if self.timezone in TIMEZONES else "北京时间"
        return Message(text=date_reply(request, zone=TIMEZONES[timezone], label=timezone) if request else "")
