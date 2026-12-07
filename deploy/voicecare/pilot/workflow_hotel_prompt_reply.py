from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MultilineInput, Output, SecretStrInput
from lfx.schema.message import Message

from hotel_prompt import DEFAULT_PROMPT, respond
from hotel_service import remember_turn
from hotel_settings import render


class VoiceCareHotelPromptReply(Component):
    display_name = "小璟 · 回复 Prompt"
    description = "设置知识问答和日常问候的系统 Prompt，可保留脱敏会话记忆。"
    icon = "Merge"
    name = "VoiceCareHotelPromptReply"

    inputs = [
        HandleInput(name="context", display_name="会话上下文", input_types=["Data", "JSON"], required=True),
        HandleInput(name="knowledge", display_name="酒店资料检索回复", input_types=["Message"]),
        HandleInput(name="booking", display_name="客房预订咨询回复", input_types=["Message"]),
        HandleInput(name="feedback", display_name="投诉与问题反馈回复", input_types=["Message"]),
        HandleInput(name="nearby", display_name="酒店周边与路线回复", input_types=["Message"]),
        HandleInput(name="weather", display_name="天气回复", input_types=["Message"]),
        HandleInput(name="time", display_name="日期与时间回复", input_types=["Message"]),
        HandleInput(name="general", display_name="其他咨询回复", input_types=["Message"]),
        BoolInput(name="enable_model", display_name="使用 DeepSeek 生成回复", value=False,
                  info="开启后，知识问答的命中资料或日常问候会用于模型生成。天气、地图、房态等工具结果保留原样。"),
        MultilineInput(name="system_prompt", display_name="系统 Prompt", value=DEFAULT_PROMPT,
                       info="填写角色、语气及回答规则。开启 DeepSeek 后，本字段直接作为系统提示词。"),
        SecretStrInput(name="deepseek_api_key", display_name="已配置的模型凭据", required=False, advanced=True),
        MultilineInput(name="reply_text", display_name="统一回复模板", value="{{reply}}",
                       info="保留 {{reply}} 展示分支原文。可加称呼、结尾，也可使用 {{hotel}}、{{phone}}。"),
        BoolInput(name="store_context", display_name="保存脱敏会话上下文", value=True),
        MultilineInput(name="no_reply", display_name="分支无结果的话术", value="客官，小璟暂未取得回复。请换一种问法再试。"),
    ]
    outputs = [Output(name="reply", display_name="最终回复", method="answer")]

    async def answer(self) -> Message:
        context = self.context.data
        for message in (self.knowledge, self.booking, self.feedback, self.nearby, self.weather, self.time, self.general):
            if message and message.text:
                if self.store_context and context.get("use_context"):
                    try:
                        remember_turn(context, message.text)
                    except (OSError, ValueError):
                        pass
                reply = message.text
                route = context.get("route")
                knowledge_hit = route == "knowledge" and "\n来源：" in reply
                if self.enable_model and not context.get("blocked") and (knowledge_hit or route == "general"):
                    generated = await respond(self.system_prompt, self.deepseek_api_key, context, reply)
                    if generated:
                        reply = f"{generated}\n\n{reply}" if knowledge_hit else generated
                text = render(self.reply_text, reply=reply, **context.get("profile", {}))
                return Message(text=text, session_id=message.session_id)
        return Message(text=render(self.no_reply, **context.get("profile", {})))
