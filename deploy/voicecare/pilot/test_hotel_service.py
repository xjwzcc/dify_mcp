import asyncio
from datetime import date
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from hotel_booking import booking_details, booking_reply, format_rooms
from hotel_retrieval import rank_passages
from hotel_service import detect_hotel_route, feedback_reply, knowledge_reply, previous_turn, remember_turn, search_library
from hotel_surroundings import parse_surroundings, surroundings_reply


class HotelTests(unittest.TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name)
        self.addCleanup(patch.stopall)
        patch("hotel_service.DATA", self.path).start()

    def test_routing_and_knowledge_source_are_scoped_to_category(self):
        self.assertEqual(detect_hotel_route("会员积分怎么用"), ("knowledge", "member"))
        self.assertEqual(detect_hotel_route("酒店附近怎么停车"), ("nearby", "nearby"))
        self.assertEqual(detect_hotel_route("房型推荐"), ("knowledge", "room"))
        self.assertEqual(detect_hotel_route("早餐几点"), ("knowledge", "hotel"))
        self.assertEqual(detect_hotel_route("后天退房，两位", True), ("booking", "booking"))
        self.assertEqual(detect_hotel_route("明天几位来入住", booking_active=True), ("booking", "booking"))
        self.assertIn("暂时没有可确认的资料", knowledge_reply("hotel", "早餐几点"))
        (self.path / "library.json").write_text(json.dumps([
            {"category": "hotel", "title": "测试.md", "chunks": [{"text": "隔离测试资料：早饭供应说明。"}]},
            {"category": "member", "title": "会员.json", "chunks": [{"text": "这是另一类资料。", "keywords": ["早餐"]}]},
        ]))
        self.assertEqual(search_library("hotel", "请问早餐几点开始"), [("测试.md", "隔离测试资料：早饭供应说明。")])

    def test_child_matches_recall_one_parent_in_both_channels(self):
        first = "会场开放时间为八点。"
        second = "入场时出示电子邀请函。"
        parent = first + second
        library = [{"id": "one", "title": "会务", "category": "hotel",
                    "chunks": [{"text": parent, "children": [first, second]}]}]
        rows = rank_passages(library, "hotel", "电子邀请函", {first: 0.8, second: 0.35})
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["text"], parent)
        self.assertEqual(rows[0]["keyword_child"], {"number": 2, "text": second})
        self.assertEqual(rows[0]["semantic_child"], {"number": 1, "text": first})
        self.assertEqual(search_library("room", "早餐"), [])

    def test_booking_dates_and_followup_without_inventing_availability(self):
        now = date(2026, 12, 6)
        proposed, error = booking_details("明天入住", {}, now)
        self.assertIsNone(error)
        self.assertEqual(proposed, {"check_in": "2026-12-07"})
        complete, error = booking_details("后天退房，两位", proposed | {"next_field": "check_out"}, now)
        self.assertIsNone(error)
        self.assertEqual(complete, {"check_in": "2026-12-07", "check_out": "2026-12-08", "guests": 2})
        with patch("hotel_booking.safe_mcp_url", return_value=None):
            reply = asyncio.run(booking_reply({"question": "后天退房，两位"}, "session", proposed, now))
        self.assertIn("2026-12-08 离店", reply)
        self.assertIn("无法确认实时房态和房价", reply)
        self.assertIsNotNone(booking_details("12月7日入住，12月7日退房", {}, now)[1])
        self.assertIsNone(format_rooms({"unexpected": 1}))

    def test_feedback_is_redacted_deduplicated_and_private_to_context(self):
        request = {"question": "投诉：走廊晚上太吵，我叫张三，电话 138 0000 0000", "scope": "private"}
        for _ in range(2):
            self.assertIn("已在此记录", feedback_reply(request))
        records = json.loads((self.path / "feedback.json").read_text())
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["category"], "噪音")
        self.assertNotIn("138", records[0]["description"])
        self.assertNotIn("张三", records[0]["description"])
        remember_turn(request | {"route": "feedback", "category": "feedback"}, "示例回复")
        self.assertEqual(previous_turn("private")["reply"], "示例回复")
        self.assertEqual(previous_turn("other"), {})

    def test_amap_link_fallback_for_route_without_credentials(self):
        self.assertEqual(parse_surroundings("怎么去南京博物院"), ("car", "南京博物院", None))
        answer = asyncio.run(surroundings_reply({"lookup": "附近小吃"}, "118.78323,32.01275", 3000))
        self.assertIn("https://uri.amap.com/search", answer)
        self.assertNotIn("距离约", answer)
