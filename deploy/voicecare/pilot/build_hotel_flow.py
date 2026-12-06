"""Generate the editable Xiaojing hotel service graph with explicit branches."""

import json
import sys

from lfx.components.input_output import ChatInput, ChatOutput
from lfx.graph import Graph

from upgrade_workflow_canvas import canvas_edge
from workflow_hotel_booking import VoiceCareHotelBooking
from workflow_hotel_feedback import VoiceCareHotelFeedback
from workflow_hotel_general import VoiceCareHotelGeneral
from workflow_hotel_knowledge import VoiceCareHotelKnowledge
from workflow_hotel_nearby import VoiceCareHotelNearby
from workflow_hotel_reply import VoiceCareHotelReply
from workflow_hotel_router import VoiceCareHotelRouter
from workflow_hotel_time import VoiceCareHotelClock
from workflow_weather import VoiceCareWeather

NAME = "小璟随行 · 酒店客服草稿"
DESCRIPTION = "南京老门东金陵文璟酒店咨询。覆盖资料检索、预订信息收集、反馈记录、周边、天气与时间。资料由工作区导入。"


def build_hotel_flow():
    chat = ChatInput().set(should_store_message=False)
    router = VoiceCareHotelRouter().set(question=chat.message_response)
    knowledge = VoiceCareHotelKnowledge().set(request=router.to_knowledge)
    booking = VoiceCareHotelBooking().set(request=router.to_booking)
    feedback = VoiceCareHotelFeedback().set(request=router.to_feedback)
    nearby = VoiceCareHotelNearby().set(request=router.to_nearby)
    weather = VoiceCareWeather().set(request=router.to_weather, default_city="南京")
    clock = VoiceCareHotelClock().set(request=router.to_time)
    general = VoiceCareHotelGeneral().set(request=router.to_general)
    reply = VoiceCareHotelReply().set(
        context=router.to_context, knowledge=knowledge.answer, booking=booking.answer,
        feedback=feedback.answer, nearby=nearby.answer, weather=weather.answer,
        time=clock.answer, general=general.answer,
    )
    output = ChatOutput().set(input_value=reply.answer, should_store_message=False)
    branches = (knowledge, booking, feedback, nearby, weather, clock, general)
    layout = {component._id: (715, index * 185) for index, component in enumerate(branches)}
    layout.update({chat._id: (0, 515), router._id: (345, 460), reply._id: (1105, 435), output._id: (1495, 515)})

    graph = Graph(start=chat, end=output).dump(name=NAME, description=DESCRIPTION)["data"]
    for node in graph["nodes"]:
        x, y = layout[node["id"]]
        node.update(type="genericNode", position={"x": x, "y": y}, selected=False)
        node["data"]["showNode"] = True
    graph["edges"] = [canvas_edge(edge) for edge in graph["edges"]]
    graph["viewport"] = {"x": 38, "y": 24, "zoom": 0.55}
    return {"name": NAME, "description": DESCRIPTION, "locked": False, "data": graph}


if __name__ == "__main__":
    json.dump(build_hotel_flow(), sys.stdout, ensure_ascii=False)
