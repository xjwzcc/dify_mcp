import unittest
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

import httpx
from lfx.components.input_output import ChatInput, ChatOutput
from lfx.graph import Graph
from lfx.schema.data import Data
from lfx.schema.message import Message

from agent_component import VoiceCareAgent
from agent_intents import detect_intent
from agent_tools import date_reply, map_reply, weather_reply
from faq_component import VoiceCareFAQ
from upgrade_agent import template, upgrade

HANGZHOU = {
    "name": "杭州", "latitude": 30.2937, "longitude": 120.1614, "country": "中国",
    "admin1": "浙江", "feature_code": "PPLA",
}


class IntentTests(unittest.TestCase):
    def test_weather_map_date_and_support_routes(self):
        cases = {
            "帮我查一下杭州明天会下雨吗？": ("weather", "杭州", 1),
            "上海市今天天气怎么样": ("weather", "上海市", 0),
            "北京故宫在哪里？": ("map", "北京故宫", 0),
            "地图上找杭州": ("map", "杭州", 0),
            "今天星期几？": ("date", None, 0),
            "我要转人工客服": ("support", None, 0),
            "退货地址在哪里？": ("faq", None, 0),
            "请问退款日期": ("faq", None, 0),
            "好的，谢谢": ("thanks", None, 0),
        }
        for question, expected in cases.items():
            with self.subTest(question=question):
                intent = detect_intent(question)
                self.assertEqual((intent["intent"], intent.get("place"), intent["offset"]), expected)

    def test_date_uses_beijing_midnight_and_day_offset(self):
        now = datetime(2026, 12, 5, 16, 30, tzinfo=timezone.utc)
        self.assertIn("2026-12-06，星期日", date_reply(detect_intent("今天星期几"), now))
        self.assertIn("2026-12-07，星期一", date_reply(detect_intent("明天几号"), now))
        self.assertTrue(detect_intent("杭州下周一天气")["unsupported_date"])


class ToolTests(unittest.IsolatedAsyncioTestCase):
    async def test_weather_reads_place_and_daily_forecast(self):
        def upstream(request):
            if request.url.host == "geocoding-api.open-meteo.com":
                self.assertEqual(request.url.params["name"], "杭州")
                return httpx.Response(200, json={"results": [HANGZHOU]})
            self.assertEqual(request.url.host, "api.open-meteo.com")
            self.assertEqual(request.url.params["forecast_days"], "3")
            return httpx.Response(200, json={"daily": {
                "time": ["2026-12-06", "2026-12-07"], "weather_code": [0, 61],
                "temperature_2m_min": [10, 13], "temperature_2m_max": [14, 17],
                "precipitation_probability_max": [0, 80],
            }})
        async with httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client:
            answer = await weather_reply(client, detect_intent("杭州明天会下雨吗"))
        self.assertIn("2026-12-07", answer)
        self.assertIn("小雨，13～17℃，最高降水概率 80%", answer)

    async def test_map_city_coordinates_and_poi_link(self):
        def upstream(request):
            entries = [HANGZHOU] if request.url.params["name"] == "杭州" else []
            return httpx.Response(200, json={"results": entries})
        async with httpx.AsyncClient(transport=httpx.MockTransport(upstream)) as client:
            city = await map_reply(client, detect_intent("地图查杭州"))
            landmark = await map_reply(client, detect_intent("北京故宫在哪里"))
        self.assertIn("纬度 30.2937、经度 120.1614", city)
        link = urlsplit(landmark.split("：")[-1])
        self.assertEqual(link.netloc, "uri.amap.com")
        self.assertEqual(parse_qs(link.query)["keyword"], ["北京故宫"])

    async def test_weather_handles_missing_place_and_provider_error(self):
        def timeout(request):
            raise httpx.ConnectTimeout("offline", request=request)
        async with httpx.AsyncClient(transport=httpx.MockTransport(timeout)) as client:
            self.assertIn("哪个城市", await weather_reply(client, detect_intent("今天天气如何")))
            self.assertIn("暂时无法返回", await weather_reply(client, detect_intent("上海今天天气怎么样")))

    async def test_faq_is_delegated_and_tone_is_editable(self):
        faq = "[{\"keywords\":[\"退款\"],\"answer\":\"请先联系购买平台。\"}]"
        for question, tone, expected in (
            ("我可以怎么退款", "亲切", "请先联系购买平台。"),
            ("转人工", "亲切", "很抱歉"),
            ("你好", "简洁", "你好，可以查询"),
        ):
            agent = VoiceCareAgent().set(request=Data(data=detect_intent(question)), faq=faq, tone=tone)
            self.assertIn(expected, (await agent.reply_message()).text)

    async def test_migration_preserves_chat_ids_and_compiles_a_runnable_graph(self):
        chat = ChatInput().set(sender_name="学员")
        faq = VoiceCareFAQ().set(question=chat.message_response, faq='[{"keywords":["退款"],"answer":"请咨询购买平台。"}]')
        output = ChatOutput().set(input_value=faq.reply_message)
        original = Graph(start=chat, end=output).dump(name="旧草稿")["data"]
        for node in original["nodes"]:
            if node["data"]["type"] == "VoiceCareFAQ":
                template(node)["deepseek_api_key"].update(value="VOICECARE_DEEPSEEK_API_KEY", load_from_db=True)
        migrated = upgrade(original)
        nodes = {node["data"]["type"]: node for node in migrated["nodes"]}
        self.assertEqual(nodes["ChatInput"]["id"], chat._id)
        self.assertEqual(template(nodes["ChatInput"])["sender_name"]["value"], "学员")
        self.assertEqual(nodes["ChatOutput"]["id"], output._id)
        self.assertEqual(template(nodes["VoiceCareAgent"])["deepseek_api_key"]["value"], "VOICECARE_DEEPSEEK_API_KEY")
        self.assertIsNone(upgrade(migrated))

        router = VoiceCareAgent().set(request=Data(data=detect_intent("今天几号")), faq="[]")
        self.assertIn("北京时间今天", (await router.reply_message()).text)
        detector = nodes["VoiceCareIntent"]["data"]["node"]["outputs"][0]
        self.assertIn(detector["types"][0], template(nodes["VoiceCareAgent"])["request"]["input_types"])
