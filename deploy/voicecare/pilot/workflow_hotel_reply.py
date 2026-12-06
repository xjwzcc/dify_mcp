from lfx.custom import Component
from lfx.io import HandleInput, Output
from lfx.schema.message import Message

from hotel_service import remember_turn


class VoiceCareHotelReply(Component):
    display_name = "小璟 · 回复与会话记忆"
    description = "汇总匹配分支，保存当前会话的脱敏上下文供下一轮追问使用。"
    icon = "Merge"
    name = "VoiceCareHotelReply"

    inputs = [
        HandleInput(name="context", display_name="会话上下文", input_types=["Data", "JSON"], required=True),
        HandleInput(name="knowledge", display_name="酒店资料检索回复", input_types=["Message"]),
        HandleInput(name="booking", display_name="客房预订咨询回复", input_types=["Message"]),
        HandleInput(name="feedback", display_name="投诉与问题反馈回复", input_types=["Message"]),
        HandleInput(name="nearby", display_name="酒店周边与路线回复", input_types=["Message"]),
        HandleInput(name="weather", display_name="天气回复", input_types=["Message"]),
        HandleInput(name="time", display_name="日期与时间回复", input_types=["Message"]),
        HandleInput(name="general", display_name="其他咨询回复", input_types=["Message"]),
    ]
    outputs = [Output(name="reply", display_name="最终回复", method="answer")]

    def answer(self) -> Message:
        for message in (self.knowledge, self.booking, self.feedback, self.nearby, self.weather, self.time, self.general):
            if message and message.text:
                try:
                    remember_turn(self.context.data, message.text)
                except (OSError, ValueError):
                    pass
                return message
        return Message(text="客官，小璟暂未取得回复。请换一种问法再试。")
