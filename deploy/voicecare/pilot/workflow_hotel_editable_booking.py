from lfx.custom import Component
from lfx.io import BoolInput, HandleInput, IntInput, MultilineInput, Output
from lfx.schema.message import Message

from datetime import datetime

from hotel_booking import booking_reply
from hotel_service import CHINA


class VoiceCareEditableHotelBooking(Component):
    display_name = "小璟 · 客房预订咨询"
    description = "按轮次确认日期和人数。可对接已配置的 MCP 房态查询。"
    icon = "CalendarCheck"
    name = "VoiceCareEditableHotelBooking"

    inputs = [
        HandleInput(name="request", display_name="本分支请求", input_types=["Data", "JSON"], required=True),
        BoolInput(name="live_query", display_name="查询实时房态", value=True, info="通过服务器配置的酒店房态接口查询。关闭时只收集咨询条件。"),
        IntInput(name="max_guests", display_name="最多入住人数", value=6, info="可填 1 至 99。"),
        MultilineInput(name="ask_text", display_name="追问缺少信息的话术", value="客官，请告诉小璟{{missing}}。"),
        MultilineInput(name="invalid_text", display_name="信息校验失败话术", value="{{error}}"),
        MultilineInput(name="handoff_text", display_name="人工办理话术", value="如需确认、修改或取消预订，请致电酒店前台 {{phone}}，由专人为您办理。"),
        MultilineInput(name="cancel_text", display_name="结束咨询话术", value="好，已结束本次预订咨询。"),
        MultilineInput(name="summary_text", display_name="已收集条件话术", value="已确认您的咨询条件：{{check_in}} 入住，{{check_out}} 离店，{{guests}} 位。"),
        MultilineInput(name="unavailable_text", display_name="房态未查询或不可用话术", value="当前无法确认实时房态和房价，请致电酒店前台 {{phone}} 办理。"),
        MultilineInput(name="empty_text", display_name="没有可用房型话术", value="本次没有查到可用房型，可调整日期后重试。"),
        MultilineInput(name="rooms_text", display_name="查到房型的话术", value="\n查询到的房型：{{rooms}}。确认预订请致电前台 {{phone}}。"),
    ]
    outputs = [Output(name="reply", display_name="分支回复", method="answer")]

    async def answer(self) -> Message:
        request = self.request.data
        if not request:
            return Message(text="")
        now = datetime.now(CHINA).date()
        settings = {name: getattr(self, name) for name in (
            "live_query", "ask_text", "invalid_text", "handoff_text", "cancel_text", "summary_text",
            "unavailable_text", "empty_text", "rooms_text",
        )}
        settings["max_guests"] = max(1, min(99, self.max_guests))
        scope = request["scope"] if request["use_context"] else None
        answer = await booking_reply(request, scope, request["booking"], now, settings=settings)
        return Message(text=answer)
