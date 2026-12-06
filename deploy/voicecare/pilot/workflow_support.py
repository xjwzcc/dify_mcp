from lfx.custom import Component
from lfx.io import DropdownInput, HandleInput, MultilineInput, Output, SecretStrInput
from lfx.schema.message import Message

from agent_component import VoiceCareAgent


class VoiceCareSupport(Component):
    display_name = "VoiceCare 客服与 FAQ"
    description = "处理问候、人工客服和售后 FAQ，可调整问答内容及客服语气。"
    icon = "Headphones"
    name = "VoiceCareSupport"

    inputs = [
        HandleInput(name="request", display_name="客服请求", input_types=["Data", "JSON"], required=True),
        DropdownInput(name="tone", display_name="客服语气", options=["亲切", "简洁"], value="亲切"),
        MultilineInput(name="faq", display_name="FAQ JSON", required=True),
        SecretStrInput(name="deepseek_api_key", display_name="DeepSeek 密钥", required=False),
    ]
    outputs = [Output(name="answer", display_name="客服回复", method="answer")]

    async def answer(self) -> Message:
        if not self.request.data:
            return Message(text="")
        support = VoiceCareAgent().set(
            request=self.request, tone=self.tone, faq=self.faq, deepseek_api_key=self.deepseek_api_key,
        )
        return await support.reply_message()
