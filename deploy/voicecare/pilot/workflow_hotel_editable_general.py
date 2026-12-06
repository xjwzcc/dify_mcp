from lfx.custom import Component
from lfx.io import HandleInput, MultilineInput, Output
from lfx.schema.message import Message

from agent_intents import literal_words
from hotel_settings import normalized, render


class VoiceCareEditableHotelGeneral(Component):
    display_name = "小璟 · 问候与兜底"
    description = "配置问候、感谢、受限话题和未识别咨询的回复。"
    icon = "Headphones"
    name = "VoiceCareEditableHotelGeneral"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        MultilineInput(name="greeting_words", display_name="问候关键词", value="你好，您好，在吗，早上好，晚上好，hello，hi",
                       info="用逗号或换行分隔，匹配整条提问。"),
        MultilineInput(name="greeting", display_name="欢迎语",
                       value="客官安好，小璟是{{hotel}}的智能侍者。您想咨询客房、早餐、停车、会员，还是老门东周边游玩？",
                       info="所有话术可使用 {{hotel}}、{{address}}、{{phone}}。"),
        MultilineInput(name="thanks_words", display_name="感谢与告别关键词", value="谢谢，谢谢你，多谢，再见，拜拜，thanks"),
        MultilineInput(name="thanks_text", display_name="感谢与告别话术",
                       value="承蒙客官垂询。若还有住宿或老门东游玩方面的问题，随时再问小璟。"),
        MultilineInput(name="blocked_text", display_name="受限话题话术",
                       value="客官，这个话题小璟暂无法协助。可继续咨询酒店住宿或周边出行。"),
        MultilineInput(name="fallback_text", display_name="未识别意图话术",
                       value="客官，小璟可以帮您了解客房、会员、早餐、停车、周边游玩或预订咨询。您想先问哪一项？"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        question = normalized(request["question"]).strip(" ，,。！？!?😊")
        if request["blocked"]:
            template = self.blocked_text
        elif not question or question in map(normalized, literal_words(self.greeting_words)):
            template = self.greeting
        elif question in map(normalized, literal_words(self.thanks_words)):
            template = self.thanks_text
        else:
            template = self.fallback_text
        return Message(text=render(template, **request["profile"]))
