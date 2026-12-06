from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MultilineInput, Output
from lfx.schema.message import Message

from hotel_service import remember_turn
from hotel_settings import render


class VoiceCareEditableHotelReply(Component):
    display_name = "小璟 · 回复与会话记忆"
    description = "汇总匹配分支，保存当前会话的脱敏上下文供下一轮追问使用。"
    icon = "Merge"
    name = "VoiceCareEditableHotelReply"

    inputs = [
        HandleInput(name="context", display_name="会话上下文", input_types=["Data", "JSON"], required=True),
        HandleInput(name="knowledge", display_name="酒店资料检索回复", input_types=["Message"]),
        HandleInput(name="booking", display_name="客房预订咨询回复", input_types=["Message"]),
        HandleInput(name="feedback", display_name="投诉与问题反馈回复", input_types=["Message"]),
        HandleInput(name="nearby", display_name="酒店周边与路线回复", input_types=["Message"]),
        HandleInput(name="weather", display_name="天气回复", input_types=["Message"]),
        HandleInput(name="time", display_name="日期与时间回复", input_types=["Message"]),
        HandleInput(name="general", display_name="其他咨询回复", input_types=["Message"]),
        MultilineInput(name="reply_text", display_name="统一回复模板", value="{{reply}}",
                       info="保留 {{reply}} 展示分支原文。可加称呼、结尾，也可使用 {{hotel}}、{{phone}}。"),
        BoolInput(name="store_context", display_name="保存脱敏会话上下文", value=True),
        MultilineInput(name="no_reply", display_name="分支无结果的话术", value="客官，小璟暂未取得回复。请换一种问法再试。"),
    ]
    outputs = [Output(name="reply", display_name="最终回复", method="answer")]

    def answer(self) -> Message:
        context = self.context.data
        for message in (self.knowledge, self.booking, self.feedback, self.nearby, self.weather, self.time, self.general):
            if message and message.text:
                if self.store_context and context.get("use_context"):
                    try:
                        remember_turn(context, message.text)
                    except (OSError, ValueError):
                        pass
                text = render(self.reply_text, reply=message.text, **context.get("profile", {}))
                return Message(text=text, session_id=message.session_id)
        return Message(text=render(self.no_reply, **context.get("profile", {})))
