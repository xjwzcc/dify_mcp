# VoiceCare Agent 使用说明

[Agent 调试站](https://www.shixunlab.cc/)供受邀同学调整工作流和试跑。登录账号由项目负责人单独发放。所有改动保存在云端 Langflow。

## 修改和调试

1. 登录后，在 **Projects** 打开 **VoiceCare 在线编辑草稿**。
2. 画布上的链路为 `Chat Input → VoiceCare FAQ → Chat Output`。`Chat Input` 接收提问，`VoiceCare FAQ` 处理问答，`Chat Output` 返回回复。
3. 要改常见问题，点击 `VoiceCare FAQ`，在 `FAQ JSON` 里找到对应条目，编辑 `keywords` 中的问法或 `answer` 中的回复。沿用已有的条件和来源字段，保留 JSON 的引号、逗号和括号。
4. 等待自动保存，再打开 **Playground**。输入「我可以怎么退款？」或你刚改过的问法。需要重测首轮时，在 Playground 开一个新会话。

[Langflow 画布说明](https://docs.langflow.org/concepts-overview) · [Playground 说明](https://docs.langflow.org/concepts-playground)

## 保存工作流

Langflow 会自动保存当前草稿。改完后等几秒，重新打开流程可确认节点、连接和 FAQ 值都已写入。要保留一份可回退的版本，在左侧打开 **Version History**，在 **Current** 点 **Save**。以后可选中该版本预览，或点 **Restore** 恢复为当前草稿。

自动保存和版本快照都保存在服务器上。调试时可以直接使用当前草稿，也可以在恢复版本后重新试跑。 [Langflow 保存与还原版本](https://docs.langflow.org/concepts-flows#save-and-restore-flow-versions)

## 让 APK 使用已验收的版本

已有 **VoiceCare APK 2.1** 使用服务器上已发布的工作流。只保存草稿或历史版本时，APK 继续使用上一版。

1. 在 Langflow 修改并保存 **VoiceCare 在线编辑草稿**，在 **Playground** 确认回复符合预期。
2. 打开 [Agent 发布页](https://www.shixunlab.cc/voicecare-studio/)，用已发放的调试账号登录。填入一个测试问题和期望回答包含的文字，例如问题填「我可以怎么退款」，期望文字填「申请售后」。
3. 点击 **运行验证**，检查实际回复。验证通过后点击 **发布工作流**。若验证后又改了草稿，请重新验证。
4. 打开 APK 2.1，点 **新对话**，用同一句问题确认回复切换到新版。

APK 2.1 可沿用原地址，无需重新打包。更早的 DeepSeek 直连版需要安装 APK 2.1。服务器只对外恢复 APK 的访客和聊天接口，旧网页试聊仍保持关闭。
