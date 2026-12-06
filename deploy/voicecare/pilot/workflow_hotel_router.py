from lfx.custom import Component
from lfx.io import HandleInput, MultilineInput, Output
from lfx.schema.data import Data

from hotel_service import hotel_request
from workflow_router import literal_words


class VoiceCareHotelRouter(Component):
    display_name = "小璟 · 酒店服务意图分流"
    description = "识别酒店内外、预订、客诉和综合咨询，延续同一会话里的未完事项。"
    icon = "GitBranch"
    name = "VoiceCareHotelRouter"

    inputs = [
        HandleInput(name="question", display_name="用户提问", input_types=["Message"], required=True),
        MultilineInput(name="blocked_words", display_name="需转回酒店咨询的词", info="用逗号或换行分隔。"),
    ]
    outputs = [
        Output(name="knowledge", display_name="酒店资料检索", method="to_knowledge", group_outputs=True),
        Output(name="booking", display_name="客房预订咨询", method="to_booking", group_outputs=True),
        Output(name="feedback", display_name="投诉与问题反馈", method="to_feedback", group_outputs=True),
        Output(name="nearby", display_name="酒店周边与路线", method="to_nearby", group_outputs=True),
        Output(name="weather", display_name="天气", method="to_weather", group_outputs=True),
        Output(name="time", display_name="日期与时间", method="to_time", group_outputs=True),
        Output(name="general", display_name="其他咨询", method="to_general", group_outputs=True),
        Output(name="context", display_name="本轮会话", method="to_context", group_outputs=True),
    ]

    def _for_route(self, route):
        request = hotel_request(self.question, literal_words(self.blocked_words))
        return Data(data=request if route == "context" or request["route"] == route else {})

    def to_knowledge(self) -> Data:
        return self._for_route("knowledge")

    def to_booking(self) -> Data:
        return self._for_route("booking")

    def to_feedback(self) -> Data:
        return self._for_route("feedback")

    def to_nearby(self) -> Data:
        return self._for_route("nearby")

    def to_weather(self) -> Data:
        return self._for_route("weather")

    def to_time(self) -> Data:
        return self._for_route("time")

    def to_general(self) -> Data:
        return self._for_route("general")

    def to_context(self) -> Data:
        return self._for_route("context")
