from lfx.custom import Component
from lfx.io import HandleInput, Output
from lfx.schema.message import Message


class VoiceCareReply(Component):
    display_name = "VoiceCare 汇总回复"
    description = "将被选中的分支回复输出到对话。"
    icon = "Merge"
    name = "VoiceCareReply"

    inputs = [
        HandleInput(name="weather", display_name="天气回复", input_types=["Message"]),
        HandleInput(name="date", display_name="日期回复", input_types=["Message"]),
        HandleInput(name="map", display_name="地图回复", input_types=["Message"]),
        HandleInput(name="support", display_name="客服回复", input_types=["Message"]),
    ]
    outputs = [Output(name="reply", display_name="最终回复", method="reply")]

    def reply(self) -> Message:
        for result in (self.weather, self.date, self.map, self.support):
            if result and result.text:
                return result
        return Message(text="暂时没有得到回复，请检查分支连线或换一种问法。")
