import re

from lfx.custom import Component
from lfx.io import HandleInput, IntInput, Output
from lfx.schema.message import Message

from hotel_service import ADDRESS, FRONT_DESK, HOTEL, knowledge_reply


class VoiceCareHotelKnowledge(Component):
    display_name = "小璟 · 酒店知识库检索"
    description = "按基础信息、会员权益、客房介绍检索资料并附来源。"
    icon = "BookOpen"
    name = "VoiceCareHotelKnowledge"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        IntInput(name="top_k", display_name="返回资料段数", value=2),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        question = request["question"]
        if request["category"] == "hotel" and re.search(r"地址|前台电话|酒店电话|联系方式", question):
            return Message(text=f"客官，{HOTEL}位于{ADDRESS}，前台电话 {FRONT_DESK}。")
        return Message(text=knowledge_reply(request["category"], request["lookup"], self.top_k))
