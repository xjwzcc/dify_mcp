import json
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
from lfx.schema.message import Message

from faq_component import VoiceCareFAQ


ENTRIES = [{"keywords": ["退货申请"], "answer": "请在订单详情中打开售后入口。"}]


class FaqComponentTest(unittest.IsolatedAsyncioTestCase):
    def component(self, question):
        return VoiceCareFAQ().set(question=Message(text=question), faq=json.dumps(ENTRIES),
                                  deepseek_api_key="test-credential")

    async def test_keyword_and_personal_status_bypass_model(self):
        with patch("faq_component.httpx.AsyncClient") as client:
            answer = await self.component("怎样发起退货申请？").reply_message()
            self.assertEqual(answer.text, ENTRIES[0]["answer"])
            answer = await self.component("我的退款到了没？").reply_message()
            self.assertIn("无法查询个人订单", answer.text)
            client.assert_not_called()

    async def test_greeting_and_refund_application_use_specific_replies(self):
        faq = Path(__file__).with_name("faq.json").read_text(encoding="utf-8")
        with patch("faq_component.httpx.AsyncClient") as client:
            for question, expected in (("你好！", "你想问什么"), ("我可以怎么退款", "申请售后"),
                                       ("已申请退款，退款到账了吗？", "无法查询个人订单")):
                component = self.component(question).set(faq=faq)
                self.assertIn(expected, (await component.reply_message()).text)
            client.assert_not_called()

    async def test_model_selects_only_an_approved_answer(self):
        response = MagicMock()
        response.json.return_value = {"choices": [{"finish_reason": "stop", "message": {
            "content": '{"index": 0, "answer": "未经审核的话术"}',
        }}]}
        with patch("faq_component.httpx.AsyncClient") as client:
            post = client.return_value.__aenter__.return_value.post = AsyncMock(return_value=response)
            answer = await self.component("要去哪里办售后？").reply_message()
            self.assertEqual(answer.text, ENTRIES[0]["answer"])
            self.assertEqual(post.await_args.kwargs["json"]["model"], "deepseek-flash")
            self.assertEqual(post.await_args.kwargs["headers"]["Authorization"], "Bearer test-credential")

            response.json.return_value["choices"][0]["message"]["content"] = '{"index": false}'
            answer = await self.component("要去哪里办售后？").reply_message()
            self.assertIn("无法确认", answer.text)

    async def test_provider_failure_is_distinct_from_no_match(self):
        with patch("faq_component.httpx.AsyncClient") as client:
            client.return_value.__aenter__.return_value.post = AsyncMock(side_effect=httpx.ReadTimeout("test"))
            with self.assertRaisesRegex(RuntimeError, "DeepSeek FAQ matching request failed"):
                await self.component("要去哪里办售后？").reply_message()
