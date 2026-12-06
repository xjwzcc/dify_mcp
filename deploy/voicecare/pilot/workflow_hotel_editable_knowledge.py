import re

from lfx.custom import Component
from lfx.io import DropdownInput, HandleInput, IntInput, MultilineInput, Output
from lfx.schema.message import Message

from hotel_service import CATEGORIES, search_library
from hotel_settings import evidence_text, render


class VoiceCareEditableHotelKnowledge(Component):
    display_name = "小璟 · 酒店知识库检索"
    description = "配置检索分类和回复话术，资料可在工作区的知识库页导入。"
    icon = "BookOpen"
    name = "VoiceCareEditableHotelKnowledge"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        DropdownInput(name="category_mode", display_name="检索分类", options=["按意图"] + list(CATEGORIES.values()), value="按意图"),
        IntInput(name="top_k", display_name="返回资料段数", value=2, info="允许 1 至 5 段。"),
        MultilineInput(name="hit_text", display_name="检索命中话术", value="客官，这里是目前能确认的信息：\n{{evidence}}",
                       info="保留 {{evidence}} 以展示匹配的资料和来源。也可使用 {{category}}、{{hotel}}、{{phone}}。"),
        MultilineInput(name="empty_text", display_name="没有资料时的话术",
                       value="客官，关于{{category}}，小璟暂时没有可确认的资料，详情可向前台垂询：{{phone}}。"),
        MultilineInput(name="contact_text", display_name="地址和联系方式话术",
                       value="客官，{{hotel}}位于{{address}}，前台电话 {{phone}}。"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        category = next((key for key, name in CATEGORIES.items() if name == self.category_mode), request["category"])
        fields = request["profile"] | {"category": CATEGORIES.get(category, category)}
        if category == "hotel" and re.search(r"地址|前台电话|酒店电话|联系方式", request["question"]):
            return Message(text=render(self.contact_text, **fields))
        hits = search_library(category, request["lookup"], self.top_k)
        evidence = evidence_text(hits)
        answer = render(self.hit_text if hits else self.empty_text, evidence=evidence, **fields)
        return Message(text=f"{answer}\n\n{evidence}" if hits and evidence not in answer else answer)
