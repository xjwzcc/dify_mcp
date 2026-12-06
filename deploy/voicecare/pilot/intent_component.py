from lfx.custom import Component
from lfx.io import HandleInput, Output
from lfx.schema.data import Data

from agent_intents import detect_intent


class VoiceCareIntent(Component):
    display_name = "VoiceCare 意图识别"
    description = "识别天气、日期、地图、问候、人工客服及售后意图，提取地点和日期。"
    icon = "GitBranch"
    name = "VoiceCareIntent"

    inputs = [HandleInput(name="question", display_name="用户问题", input_types=["Message"], required=True)]
    outputs = [Output(name="intent", display_name="识别结果", method="route")]

    def route(self) -> Data:
        return Data(data=detect_intent(self.question.text or ""))
