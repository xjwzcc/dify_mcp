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

**当前部署仅开放网页调试。** VoiceCare APK 2.1 调用的访客和聊天接口已下线，返回 HTTP 410。这个状态下，保存草稿、保存历史版本以及 Playground 试跑都只在 Langflow 中生效。

恢复安卓使用时，由管理员启用发布服务，复用现有云端 Langflow，并恢复 APK 在 `shixunlab.cc` 上的 `/voicecare/api/v1/guest` 和 `/voicecare/api/v1/chat` 两条入口。旧的网页试聊入口可以继续关闭。发布服务会读取指定的已保存草稿，试跑并锁定版本，再让网关指向这个版本。 [发布服务与网关接入说明](../studio/README.md)

网关接好后，每次变更按 **保存草稿 → Playground 试跑 → 验证并发布 → 用 APK 开新对话复测** 操作。验收时用同一句问题确认安卓返回的确是新版本内容。APK 2.1 可沿用原地址，无需重新打包。更早的 DeepSeek 直连版需要安装 APK 2.1。
