# VoiceCare 本机试点

链路为 VoiceCare 网关 → Langflow 已选流程。Langflow 和网关分别使用持久化 SQLite，两个 HTTP 入口均绑定回环地址。Compose 项目名为 `voicecare-pilot`，使用独立容器、网络和数据卷。

## 启动

使用支持 Compose v2 的 Docker。以下命令在本目录执行。试点给 Langflow 容器分配 1280 MiB，网关 128 MiB，并关闭容器的交换空间。Langflow 以单进程启动，按需加载组件。

```bash
python3 configure.py runtime
docker compose config --quiet
docker compose run --rm --no-deps langflow python /app/pilot/bootstrap.py --prepare
docker compose up -d langflow
curl -fsS http://127.0.0.1:17860/health
docker compose exec -T langflow python /app/pilot/bootstrap.py
(umask 077; docker compose exec -T langflow cat /app/data/voicecare-gateway.env > runtime/gateway.env)
docker compose --profile gateway up -d --build voicecare-gateway
```

等待 Langflow 健康检查返回 `{"status":"ok"}` 后再执行初始化。首次启动的管理账号保存在 `runtime/langflow.env`。Langflow 后台地址为 `http://127.0.0.1:17860`，VoiceCare 网关为 `http://127.0.0.1:18081`。初始化再次运行时会保留已有的流程和网关凭据。

## 编辑和切换

用后台的「VoiceCare 客服草稿」试聊。`VoiceCare FAQ` 节点的 `FAQ JSON` 包含常见问法和审核答案，示例见 `pilot/faq.json`。把办理条件、例外和官方入口写进各条审核答案。关键词未能唯一确定答案时，已配置的 DeepSeek Flash 可以选择一条 FAQ，回复沿用该条审核原文。缺少适用条件时走兜底。

首版六条 FAQ 是通用验收样例。问题类型参考 [Bitext 客服公开数据集](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset)，办理流程参考各条 `source` 对应的 Apple Store 公开帮助。样例只提供通用自助路径，实际条件由用户的订单页面和商家政策决定。运营人员可在草稿替换这些样例，再试聊和切换版本。

DeepSeek 密钥存为草稿节点引用的 Langflow Credential。`pilot/stage.py` 接收来自标准输入的 JSON，其中 `faq` 是可选的 FAQ 条目列表，`deepseek_api_key` 是可选的凭据。运行脚本前按启动章节的 `--prepare` 命令生成当前组件定义。升级原有草稿时，脚本只更新 FAQ 节点，使用版本令牌保护并发编辑。真实 FAQ 和凭据应通过私有部署输入提供。

网关固定调用 `runtime/gateway.env` 的 `LANGFLOW_FLOW_ID`。「VoiceCare 客服试点」初始为锁定状态。上线新规则时，复制试聊通过的流程，锁定副本，更新网关配置中的流程 ID，然后重新创建网关容器。恢复上一版时，把该 ID 切回上一版并重新创建网关容器。保留旧流程一并回归真实问题。

```bash
docker compose --profile gateway up -d --no-deps --force-recreate voicecare-gateway
```

## 网关接口

管理员先签发一次性激活码。激活码 24 小时有效。

```bash
docker compose exec -T voicecare-gateway node server.cjs issue /data/activation.txt
(umask 077; docker compose exec -T voicecare-gateway cat /data/activation.txt > runtime/activation.txt)
docker compose exec -T voicecare-gateway rm /data/activation.txt
```

- `POST /api/v1/activate` 接收 `{"activationCode":"…"}`，返回 `deviceId` 和 `deviceToken`。
- `POST /api/v1/chat` 使用设备令牌作为 Bearer，接收 `{"message":"…","requestId":"<UUID>","sessionId":null}`，返回 `answer`、`sessionId` 和 `requestId`。首轮及新对话使用 `null`，续接时使用上轮返回的 `sessionId`。同一次操作的重试复用 `requestId`。
- `docker compose exec -T voicecare-gateway node server.cjs revoke <deviceId>` 撤销设备令牌。

用一个新的激活码执行 `python3 smoke.py runtime/activation.txt runtime/smoke-device-id.txt`。验证结束后可按上面的命令撤销该测试设备。
