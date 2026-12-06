import re

from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MultilineInput, Output
from lfx.schema.message import Message

from hotel_service import record_feedback
from hotel_settings import keyword_match, render


class VoiceCareEditableHotelFeedback(Component):
    display_name = "小璟 · 客诉与反馈记录"
    description = "可编辑问题分类和话术，并选择是否保存脱敏反馈。"
    icon = "ClipboardList"
    name = "VoiceCareEditableHotelFeedback"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        BoolInput(name="record_enabled", display_name="保存脱敏反馈", value=True),
        MultilineInput(name="categories", display_name="反馈分类规则", value="卫生：卫生，不干净，污渍\n噪音：噪，吵，隔音\n设施：故障，坏了，漏水\n服务：态度，服务",
                       info="每行填「分类名称：关键词1，关键词2」。首次命中生效。"),
        MultilineInput(name="ask_text", display_name="缺少详情话术",
                       value="客官，抱歉给您添了困扰。请说说问题出现在哪里、具体发生了什么。若需现场协助，请联系前台 {{phone}}。"),
        MultilineInput(name="saved_text", display_name="已记录话术",
                       value="客官，抱歉给您添了困扰。小璟已记录您的{{category}}反馈。若需现场处理，请致电前台 {{phone}}。",
                       info="话术可用 {{category}}、{{hotel}}、{{phone}}。"),
        MultilineInput(name="unsaved_text", display_name="未记录话术",
                       value="客官，抱歉给您添了困扰。若需现场处理，请致电前台 {{phone}}，由工作人员协助。"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        detail = re.sub(r"^\s*(我想|我要|我有)?(投诉|反馈|举报)(一下|问题)?\s*[：:，,。！？]*\s*", "", request["question"])
        category, _ = keyword_match(detail, self.categories)
        category = category or "其他"
        fields = request["profile"] | {"category": category}
        if len(detail.strip(" ，。！？!?")) < 4:
            return Message(text=render(self.ask_text, **fields))
        try:
            saved = self.record_enabled and record_feedback(request["scope"], category, detail)
        except (OSError, ValueError):
            saved = False
        return Message(text=render(self.saved_text if saved else self.unsaved_text, **fields))
