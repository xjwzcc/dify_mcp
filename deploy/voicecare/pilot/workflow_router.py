"""Editable routing rules for the visual VoiceCare workflow."""

import re
import unicodedata

from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MultilineInput, Output
from lfx.schema.data import Data

from agent_intents import detect_intent


def literal_words(value):
    return tuple(filter(None, (word.strip() for word in re.split(r"[,，\n]", value or ""))))


def route_question(question, overrides, use_defaults):
    normalized = unicodedata.normalize("NFKC", question)
    for intent, value in overrides:
        for word in literal_words(value):
            if word.casefold() in normalized.casefold():
                return detect_intent(question, preferred=intent, extra_term=word)
    if use_defaults:
        return detect_intent(question)
    return {"question": question, "intent": "faq", "offset": 0}


class VoiceCareRouter(Component):
    display_name = "VoiceCare 意图识别"
    description = "附加关键词优先匹配，可开关内置规则。天气、日期、地图和客服各有一条画布连线。"
    icon = "GitBranch"
    name = "VoiceCareRouter"

    inputs = [
        HandleInput(name="question", display_name="用户问题", input_types=["Message"], required=True),
        MultilineInput(name="weather_words", display_name="天气关键词", info="用换行或逗号分隔。"),
        MultilineInput(name="date_words", display_name="日期关键词", info="用换行或逗号分隔。"),
        MultilineInput(name="map_words", display_name="地图关键词", info="用换行或逗号分隔。"),
        BoolInput(name="default_rules", display_name="启用内置识别规则", value=True),
    ]
    outputs = [
        Output(name="weather", display_name="天气", method="to_weather", group_outputs=True),
        Output(name="date", display_name="日期", method="to_date", group_outputs=True),
        Output(name="map", display_name="地图", method="to_map", group_outputs=True),
        Output(name="support", display_name="客服及 FAQ", method="to_support", group_outputs=True),
    ]

    def _for_intent(self, intent):
        request = route_question(self.question.text or "", (
            ("weather", self.weather_words), ("date", self.date_words), ("map", self.map_words),
        ), self.default_rules)
        destination = request["intent"] if request["intent"] in ("weather", "date", "map") else "support"
        return Data(data=request if intent == destination else {})

    def to_weather(self) -> Data:
        return self._for_intent("weather")

    def to_date(self) -> Data:
        return self._for_intent("date")

    def to_map(self) -> Data:
        return self._for_intent("map")

    def to_support(self) -> Data:
        return self._for_intent("support")
