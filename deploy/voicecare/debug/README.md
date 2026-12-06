# VoiceCare Agent 使用说明

[Agent 调试站](https://www.shixunlab.cc/)供受邀同学调整工作流和试跑。登录账号由项目负责人单独发放。所有改动保存在云端 Langflow。

## 修改和调试

1. 登录后，在 **Projects** 打开 **VoiceCare 在线编辑草稿**。
2. 画布连接顺序是 `Chat Input → VoiceCare 意图识别 → VoiceCare 客服与查询工具 → Chat Output`。点击 **VoiceCare 客服与查询工具** 可以选择 **亲切** 或 **简洁**，也可以编辑 `FAQ JSON` 的 `keywords` 和 `answer`。请保留条目的适用条件、来源和 JSON 格式。
3. 等待自动保存，再打开 **Playground**。需要重测首轮时，开一个新会话。

| 测试问题 | 应看到的结果 |
| --- | --- |
| 杭州明天会下雨吗？ | 杭州当地日期、天气、温度范围和最高降水概率 |
| 今天星期几？ | 北京时间的日期和星期 |
| 地图查杭州 | 城市坐标和高德地图搜索链接 |
| 北京故宫在哪里？ | 高德地图地点搜索链接 |
| 我要转人工客服 | 按所选语气给出联系平台客服的步骤 |
| 我可以怎么退款？ | 已审核的售后 FAQ |

[Langflow 画布说明](https://docs.langflow.org/concepts-overview) · [Playground 说明](https://docs.langflow.org/concepts-playground)

## 保存工作流

Langflow 会自动保存当前草稿。改完后等几秒，重新打开流程可确认节点、连接和 FAQ 值都已写入。要保留一份可回退的版本，在左侧打开 **Version History**，在 **Current** 点 **Save**。以后可选中该版本预览，或点 **Restore** 恢复为当前草稿。

自动保存和版本快照都保存在服务器上。调试时可以直接使用当前草稿，也可以在恢复版本后重新试跑。 [Langflow 保存与还原版本](https://docs.langflow.org/concepts-flows#save-and-restore-flow-versions)

## 让 APK 使用已验收的版本

已有 **VoiceCare APK 2.1** 使用服务器上已发布的工作流。只保存草稿或历史版本时，APK 继续使用上一版。

1. 在 Langflow 修改并保存 **VoiceCare 在线编辑草稿**，在 **Playground** 确认回复符合预期。
2. 打开 [Agent 发布页](https://www.shixunlab.cc/voicecare-studio/)，用已发放的调试账号登录。填入一个测试问题和期望回答包含的文字，例如问题填「今天星期几」，期望文字填「北京时间今天」。
3. 点击 **运行验证**，检查实际回复。验证通过后点击 **发布工作流**。若验证后又改了草稿，请重新验证。
4. 打开 APK 2.1，点 **新对话**，用同一句问题确认回复切换到新版。

APK 2.1 可沿用原地址，无需重新打包。更早的 DeepSeek 直连版需要安装 APK 2.1。服务器只对外恢复 APK 的访客和聊天接口，旧网页试聊仍保持关闭。
