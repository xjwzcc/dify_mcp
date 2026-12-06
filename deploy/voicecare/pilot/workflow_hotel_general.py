from lfx.custom import Component
from lfx.io import HandleInput, MultilineInput, Output
from lfx.schema.message import Message

from hotel_service import general_reply


class VoiceCareHotelGeneral(Component):
    display_name = "小璟 · 小璟问候与兜底"
    description = "处理寒暄、模糊问题和酒店服务范围外的咨询。"
    icon = "Headphones"
    name = "VoiceCareHotelGeneral"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        MultilineInput(name="greeting", display_name="欢迎语", value="客官安好，小璟是南京老门东金陵文璟酒店的智能侍者。您想咨询客房、早餐、停车、会员，还是老门东周边游玩？"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if request.get("blocked"):
            return Message(text="客官，这个话题小璟暂无法协助。可继续咨询酒店住宿或周边出行。")
        return Message(text=general_reply(request["question"], self.greeting) if request else "")
