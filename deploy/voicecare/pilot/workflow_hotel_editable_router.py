from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, MessageTextInput, MultilineInput, Output
from lfx.schema.data import Data

from agent_intents import literal_words
from hotel_service import ADDRESS, FRONT_DESK, HOTEL, detect_hotel_route, hotel_request
from hotel_settings import ROUTES, RULES, keyword_match


class VoiceCareEditableHotelRouter(Component):
    display_name = "小璟 · 酒店服务意图分流"
    description = "按配置的关键词和顺序选择分支。可编辑酒店资料和是否沿用多轮上下文。"
    icon = "GitBranch"
    name = "VoiceCareEditableHotelRouter"

    inputs = [
        HandleInput(name="question", display_name="用户提问", input_types=["Message"], required=True),
        MultilineInput(name="rules", display_name="关键词分流规则", value=RULES,
                       info="每行填「意图：关键词1，关键词2」，从上到下首次命中。意图可填基础信息、会员、客房、预订、投诉、周边、天气、时间、其他。"),
        BoolInput(name="builtin_fallback", display_name="未命中时补充内置规则", value=True,
                  info="关闭后，未命中的问题进入其他咨询。开启会话记忆时，仍可延续刚才的话题或预订。"),
        BoolInput(name="use_context", display_name="读取同会话上下文", value=True),
        MessageTextInput(name="hotel_name", display_name="酒店名称", value=HOTEL),
        MessageTextInput(name="hotel_address", display_name="酒店地址", value=ADDRESS),
        MessageTextInput(name="hotel_phone", display_name="酒店前台电话", value=FRONT_DESK),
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

    def select_route(self, question, pending):
        name, word = keyword_match(question, self.rules, ROUTES)
        if name:
            return (*ROUTES[name], word)
        if self.builtin_fallback:
            return (*detect_hotel_route(question, pending), None)
        if pending and detect_hotel_route(question, True)[0] == "booking":
            return "booking", "booking", None
        return "general", "general", None

    def _for_route(self, route):
        request = hotel_request(
            self.question, literal_words(self.blocked_words),
            select_route=self.select_route, use_context=self.use_context,
        )
        request["profile"] = {"hotel": self.hotel_name, "address": self.hotel_address, "phone": self.hotel_phone}
        request["use_context"] = self.use_context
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
