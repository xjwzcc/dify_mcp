from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, Output
from lfx.schema.message import Message

from hotel_service import feedback_reply


class VoiceCareHotelFeedback(Component):
    display_name = "小璟 · 客诉与反馈记录"
    description = "收集具体情况，保存脱敏后的反馈并引导致电前台。"
    icon = "ClipboardList"
    name = "VoiceCareHotelFeedback"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        BoolInput(name="record_enabled", display_name="保存脱敏反馈", value=True),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        return Message(text=feedback_reply(request, self.record_enabled) if request else "")
