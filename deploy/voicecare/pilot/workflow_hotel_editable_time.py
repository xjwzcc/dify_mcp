import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from lfx.custom import Component
from lfx.io import HandleInput, MessageTextInput, MultilineInput, Output
from lfx.schema.message import Message

from agent_tools import DAY_LABELS, WEEKDAYS
from hotel_settings import render


class VoiceCareEditableHotelClock(Component):
    display_name = "小璟 · 日期与时间"
    description = "修改时区、时区名称、日期与时钟回复模板。"
    icon = "Clock"
    name = "VoiceCareEditableHotelClock"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        MessageTextInput(name="timezone", display_name="时区", value="Asia/Shanghai", info="使用 IANA 时区名称，例如 Asia/Shanghai、Asia/Tokyo、UTC。"),
        MessageTextInput(name="zone_label", display_name="回复中的时区称呼", value="北京时间"),
        MultilineInput(name="date_text", display_name="日期话术", value="{{zone}}{{day}}是 {{date}}，星期{{weekday}}。",
                       info="可用 {{zone}}、{{day}}、{{date}}、{{weekday}}、{{time}}。"),
        MultilineInput(name="clock_text", display_name="几点的话术", value="{{zone}}现在是 {{time}}。"),
        MultilineInput(name="unsupported_text", display_name="不支持的日期话术",
                       value="可以查询今天、前天、昨天、明天、后天或大后天的{{zone}}日期。你想查哪一天？"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        zone = self.zone_label or self.timezone
        if request["unsupported_date"]:
            return Message(text=render(self.unsupported_text, zone=zone))
        try:
            now = datetime.now(ZoneInfo(self.timezone))
        except (ValueError, ZoneInfoNotFoundError):
            raise ValueError("时区配置无效，请填写 Asia/Shanghai、UTC 等 IANA 时区名称。") from None
        offset = request["offset"]
        day = now.date() + timedelta(days=offset)
        template = self.clock_text if re.search(r"几点|当前时间|现在是什么时间", request["question"]) else self.date_text
        return Message(text=render(template, zone=zone, day=DAY_LABELS[offset], date=day.isoformat(),
                                   weekday=WEEKDAYS[day.weekday()], time=f"{now:%H:%M}"))
