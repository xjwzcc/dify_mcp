import httpx
from lfx.custom import Component
from lfx.io import DropdownInput, HandleInput, MultilineInput, Output, SecretStrInput
from lfx.schema.message import Message

from agent_tools import date_reply, map_reply, weather_reply
from faq_component import VoiceCareFAQ


class VoiceCareAgent(Component):
    display_name = "VoiceCare 客服与查询工具"
    description = "根据意图查询天气、北京时间或地图，也可按已审核 FAQ 回复售后问题。"
    icon = "Headphones"
    name = "VoiceCareAgent"

    inputs = [
        HandleInput(name="request", display_name="识别结果", input_types=["Data", "JSON"], required=True),
        DropdownInput(name="tone", display_name="客服语气", options=["亲切", "简洁"], value="亲切"),
        MultilineInput(name="faq", display_name="FAQ JSON", required=True),
        SecretStrInput(name="deepseek_api_key", display_name="DeepSeek 密钥", required=False),
    ]
    outputs = [Output(name="reply", display_name="回复", method="reply_message")]

    async def reply_message(self) -> Message:
        request = self.request.data
        intent = request["intent"]
        friendly = self.tone == "亲切"
        if intent in ("weather", "map"):
            query = weather_reply if intent == "weather" else map_reply
            async with httpx.AsyncClient(timeout=httpx.Timeout(6.0, connect=3.5)) as client:
                answer = await query(client, request)
        elif intent == "date":
            answer = date_reply(request)
        elif intent == "greeting":
            answer = ("你好！我可以帮你了解退款、退货、物流等常见问题，也能查天气、日期和地图。你想了解什么？"
                      if friendly else "你好，可以查询售后 FAQ、天气、日期和地图。")
        elif intent == "thanks":
            answer = "不客气！还有其他问题可以继续问我。" if friendly else "不客气。"
        elif intent == "support":
            steps = "请打开原购买平台的订单详情，选择联系商家或平台客服，并保留订单和沟通记录。"
            answer = f"很抱歉给你带来困扰。{steps}" if friendly else steps
        else:
            faq = VoiceCareFAQ().set(
                question=Message(text=request["question"]), faq=self.faq, deepseek_api_key=self.deepseek_api_key,
            )
            return await faq.reply_message()
        return Message(text=answer)
