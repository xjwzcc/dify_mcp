"""Generate the editable Xiaojing hotel service graph with explicit branches."""

import json
import sys

from lfx.components.input_output import ChatInput, ChatOutput
from lfx.graph import Graph

from canvas_layout import canvas_edge
from workflow_hotel_editable_booking import VoiceCareEditableHotelBooking
from workflow_hotel_editable_feedback import VoiceCareEditableHotelFeedback
from workflow_hotel_editable_general import VoiceCareEditableHotelGeneral
from workflow_hotel_editable_knowledge import VoiceCareEditableHotelKnowledge
from workflow_hotel_editable_nearby import VoiceCareEditableHotelNearby
from workflow_hotel_prompt_reply import VoiceCareHotelPromptReply
from workflow_hotel_editable_router import VoiceCareEditableHotelRouter
from workflow_hotel_editable_time import VoiceCareEditableHotelClock
from workflow_hotel_editable_weather import VoiceCareEditableHotelWeather

NAME = "小璟随行 · 酒店客服草稿"
DESCRIPTION = "南京老门东金陵文璟酒店咨询。覆盖资料检索、预订信息收集、反馈记录、周边、天气与时间。资料由工作区导入。"


def build_hotel_flow():
    chat = ChatInput().set(should_store_message=False)
    router = VoiceCareEditableHotelRouter().set(question=chat.message_response)
    knowledge = VoiceCareEditableHotelKnowledge().set(request=router.to_knowledge)
    booking = VoiceCareEditableHotelBooking().set(request=router.to_booking)
    feedback = VoiceCareEditableHotelFeedback().set(request=router.to_feedback)
    nearby = VoiceCareEditableHotelNearby().set(request=router.to_nearby)
    weather = VoiceCareEditableHotelWeather().set(request=router.to_weather, default_city="南京")
    clock = VoiceCareEditableHotelClock().set(request=router.to_time)
    general = VoiceCareEditableHotelGeneral().set(request=router.to_general)
    reply = VoiceCareHotelPromptReply().set(
        context=router.to_context, knowledge=knowledge.answer, booking=booking.answer,
        feedback=feedback.answer, nearby=nearby.answer, weather=weather.answer,
        time=clock.answer, general=general.answer,
    )
    output = ChatOutput().set(input_value=reply.answer, should_store_message=True)
    branches = (knowledge, booking, feedback, nearby, weather, clock, general)
    layout = {component._id: (715, index * 560) for index, component in enumerate(branches)}
    layout.update({chat._id: (0, 1675), router._id: (345, 1600), reply._id: (1105, 1600), output._id: (1495, 1675)})

    graph = Graph(start=chat, end=output).dump(name=NAME, description=DESCRIPTION)["data"]
    for node in graph["nodes"]:
        x, y = layout[node["id"]]
        node.update(type="genericNode", position={"x": x, "y": y}, selected=False)
        node["data"]["showNode"] = True
    prompt = next(node for node in graph["nodes"] if node["data"]["type"] == "VoiceCareHotelPromptReply")
    prompt["data"]["node"]["template"]["deepseek_api_key"].update(value="VOICECARE_DEEPSEEK_API_KEY", load_from_db=True)
    graph["edges"] = [canvas_edge(edge) for edge in graph["edges"]]
    graph["viewport"] = {"x": 38, "y": 24, "zoom": 0.55}
    return {"name": NAME, "description": DESCRIPTION, "locked": False, "data": graph}


if __name__ == "__main__":
    json.dump(build_hotel_flow(), sys.stdout, ensure_ascii=False)
