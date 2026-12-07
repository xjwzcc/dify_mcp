# VoiceCare 在线工作区

编辑者通过独立云主机上的 Langflow 编辑自己的工作流。在同一域名的 `/voicecare-studio/` 运行验收问题，核对回复后发布。试跑使用独立会话和锁定副本。草稿在验证后有改动时，需要重新验证。已发布版本及当前指针保存在云端数据卷中。

现有网页和 APK 2.1 的 HTTPS 地址继续指向原 VoiceCare 网关。网关首次改接工作区的 `/voicecare-live` 后，后续发布只更新工作区的线上版本指针。试跑与发布均通过服务端 API 完成，无需编辑者导出 JSON 或运行本机服务。

## 编辑小璟随行

在画布上找到「酒店服务意图分流」，点「关键词分流规则」右侧的「展开文本编辑器」。按一行一个意图调整关键词和顺序，再点「完成编辑」。例如把「时间：查时钟」放到最上面。若要完全按自己的关键词分流，可关闭「未命中时补充内置规则」。

天气、日期、周边地图、预订、客诉和知识库各有独立节点。点击节点后编辑中文字段。预订节点可以切换房态查询和咨询模式。知识库的文件在工作区「酒店知识库」页上传，检索节点可调分类、返回段数和命中或未命中的话术。话术里的 `{{date}}`、`{{evidence}}` 等变量会用运行结果填充。

修改后在画布右上角打开 Playground，提问检查当前草稿。确认后，在工作区首页对草稿重新运行验证，再发布该次验证的版本。网页里的规则、参数和话术修改随工作流发布生效。

## 工作区主机

在独立 Linux 云主机检出本仓库，配置 HTTPS 域名、Docker Compose 和 Nginx。生产教学 ECS 继续运行原应用。只允许互联网访问 HTTPS，将 Langflow 和 Studio 容器端口绑定在回环地址。工作区使用自己的 Langflow 管理账号、普通编辑账号和试用模型凭据。Langflow 禁止用户上传组件代码，`VoiceCare FAQ` 使用仓库里登记的组件。

把工作区的 `STUDIO_RUNTIME_DIR` 设置为云主机上的私有目录。创建 `langflow.env`，配置 `LANGFLOW_SUPERUSER`、`LANGFLOW_SUPERUSER_PASSWORD` 和随机 `LANGFLOW_SECRET_KEY`。创建空的 `studio.env`，使 Compose 可以先启动 Langflow。

```bash
docker compose -f deploy/voicecare/studio/compose.yaml config --quiet
docker compose -f deploy/voicecare/studio/compose.yaml up -d --build langflow
curl -fsS http://127.0.0.1:17863/health
```

给 `provision.py` 的私有输入 JSON 提供 `editor`、`password` 和 `origin`。`origin` 是完整 HTTPS 源，例如 `https://agent.example.com`。`deepseek_api_key` 可选，提供时使用编辑工作区专属模型凭据。通过标准输入传给容器，在同一台云主机上把生成文件写入私有目录。

```bash
umask 077
docker compose -f deploy/voicecare/studio/compose.yaml exec -T -e PYTHONPATH=/app/pilot langflow \
  python /app/studio/provision.py < "$STUDIO_RUNTIME_DIR/provision.json"
docker compose -f deploy/voicecare/studio/compose.yaml exec -T langflow \
  cat /app/data/voicecare-studio.env > "$STUDIO_RUNTIME_DIR/studio.env"
docker compose -f deploy/voicecare/studio/compose.yaml up -d --build studio
```

按 `nginx.conf.template` 配置独立虚拟主机，填入域名、证书路径和 `studio.env` 的 `STUDIO_PROXY_KEY`。用 `htpasswd` 在云主机安全创建一个与 `STUDIO_EDITOR` 同名的 Studio 登录账号，文件路径为 `/etc/nginx/voicecare-studio.htpasswd`。完成 `nginx -t` 后重载 Nginx。编辑者可登录 `/voicecare-studio/`，页面会打开对应的 Langflow 草稿。首次切换网关前，请先在浏览器验证并发布初始工作流。

## 初次接入现有 APK 网关

在运行 VoiceCare 网关的 ECS 私有运行目录写入 `studio-relay.env`。其中 `LANGFLOW_FLOW_ID` 对应工作区的 `STUDIO_ROUTE_ID`，`LANGFLOW_API_KEY` 对应 `STUDIO_RELAY_KEY`。设置 `VOICECARE_STUDIO_RELAY_URL` 为 `https://<工作区域名>/voicecare-live`，在已有的 Compose 参数后加上 `studio/gateway-override.yaml`，只重建 `voicecare-gateway`。APK 使用原 URL 和原访客会话协议。

验收时在浏览器改一个可识别的回答，运行验证并发布，再用公网试聊页和 APK 客户端提问。切换前记录当前网关配置。若首次迁移需要回切，移除最后添加的 Compose 覆盖文件，并以原配置重建 `voicecare-gateway`。

## 知识索引与节点配置

ECS 版工作区在调试 Compose 上叠加 `debug/publish-addon.yaml` 和 `debug/knowledge-addon.yaml`。检索容器使用固定版本的 BGE 中文向量模型，在共享的 `hotel-data` 卷中自动为新增或更新的资料段生成索引。工作流与网页调试使用同一检索服务。索引就绪前，工作流可继续按关键词检索。替换同名资料时，新检索不会返回被替换的旧段落。

「知识库」页可以分别检查混合检索、语义检索和关键词匹配，查看段号、相似度和原文。「工作流」页左侧可选节点，中间编辑字段，右侧试跑草稿和发布。选择「回复 Prompt」，输入「系统 Prompt」，开启「使用 DeepSeek 生成回复」并保存，即可试跑模型问答。工具查询仍使用工作流的已配置话术。完整连线可以用「打开 Langflow 画布」查看和调整。

### 将知识资料持久化到 OSS

在线部署再叠加 `debug/knowledge-oss-addon.yaml`，将 `knowledge/oss.env.example` 所列配置写入私有运行目录中的 `knowledge-oss.env`。使用同地域私有桶、独立的 `voicecare/knowledge/v1/` 前缀和 `knowledge/oss-policy.json` 所列最小权限。角色凭据通过 ECS IMDSv2 刷新。临时凭据和工作区内部验证密钥不得写入 Git。

OSS 保存原始上传文件、当前切分目录和向量索引，上传对象使用 OSS 服务端加密。切换时，由单实例 Studio 在 OSS 目录尚为空时读入已有的段落文件，存入并验证后再确认可用。旧版本没有保留原文件字节的资料只迁移已解析段落。索引服务从 OSS 加载或重建向量，并在 OSS 提交成功后显示已索引。Studio 和索引服务把旧资料卷挂载为只读，用于一次性迁移和读取已有反馈。会话和反馈按当前工作区流程管理。

## 通用工作流

经现有编辑登录打开 `/voicecare-studio/workflows.html`。先新建工作流或复制只读「小璟客服示例」，再从节点库添加并拖动节点。通过输出和输入端口连线，保存草稿后试跑。成功试跑的草稿可发布，每条流程的发布版独立保存，可在同一网页单独运行。工作流与加密凭据位于 Studio 数据卷的 `workflows.json`，随该卷备份。完整小璟原流程仍可通过面包屑导航进入。

支持开始、输出、分支、文本模板、JSON 提取、HTTP、知识检索和 LLM 节点。可使用 `{{input.question}}`、`{{previous.text}}`、`{{nodes.request.body.name}}` 引用数据。HTTP 支持公网 HTTPS，请求的鉴权可在「连接凭据」中创建并绑定确切域名。凭据密文绑定工作区代理密钥，轮换该密钥前须重新配置已有连接。LLM 接收兼容 Chat Completions 的 URL、模型、系统 Prompt 和单独的连接凭据。通用流程引用同一套已有的私有知识库。

节点交互参考 [Dify 节点文档](https://docs.dify.ai/en/cloud/use-dify/nodes/http-request)。工作流定义使用本项目的数据格式。
