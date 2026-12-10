# zcode __APP_VERSION__

从 VOS 应用抽屉打开 zcode，应用使用当前 VOS 账户。在「模型连接」
菜单选择「选择 V-Scheduler 模型」打开工作区的模型选择器，或选择
「添加第三方模型供应商」，使用预设或填写自定义地址和模型。
V-Scheduler 只列出当前账户可用的模型。同一菜单中的「VOS 使用与 API 文档」
会在应用内打开本文档。

在「设置 → 通用 → 语言」中可选择「跟随 VOS」或固定语言。项目使用
安装时选择的 VOS 存储位置。可从项目菜单清理项目数据，确认前检查清理范围。

从 V-Scheduler 导入的 Ollama 模型按后端能力显示思考选项。只支持开关时，仅可选择「开启」或「关闭」。没有思考控制的模型不提供深度选项。Chat Completions 和 Responses 分别使用 reasoning_effort 和 reasoning.effort。

## 插件与 VOS 应用

从工作区左侧打开「插件市场」。PDF、Word、电子表格和演示文档使用
自带的文档插件。Excalidraw 和 Craft 编辑器可从市场安装，在 zcode
中运行。市场中的 PhotoCraft 编辑器与 VOS PhotoCraft 应用的存储集成
分别配置。

Jupyter 运行单元格需要可访问的 Jupyter Server 和 Python 内核。
Typst 工作台需要其运行环境中的 Typst 可执行文件。当前发布的 KiCad
插件面向 macOS KiCad 10。Zotero 插件依赖本地 Zotero 应用。
GitHub 和 GitLab 技能需要各自的 CLI 和服务授权。ZCode Sites 通过官方
ZCode Sites 服务发布网站。

在对话中可请 zcode 列出 V-Office「我的文档」、搜索指定 HybRAG
知识库、查看 Image Studio 模型、浏览 AI Album 或列出 PhotoCraft
存储卷。对应 VOS 应用需要已安装，且当前账户有访问权限。打开「设置 → MCP 服务器」，在范围菜单中
选择「用户」，即可找到「vos-mcphub」，它连接本机 VOS 的 MCPHub，并使用当前账户可访问的工具。

在「管理机器人」中配对飞书、Lark、Telegram 或微信，并设定机器人可用
的工作区。使用 V-Scheduler 的机器人在账户会话过期或应用重启后，需要从
VOS 重新打开 zcode。

## 费用报销

在项目会话中说「我要报销」，上传发票和附件，核对科目、页数和原借款后，
可按公司模板生成 Excel。默认用会话模型识别发票，也可要求使用账户有权限的
V-Lens 本地 OCR。可将副本上传到 V-Office 在线编辑。命令和完整步骤见
「模型连接 → VOS 使用与 API 文档」中的「报销单与 V-Lens」。

核对预览时可查看报销制度节选配置给出的限额和科目提示。出差住宿、异地工作餐、加班交通与加班工作餐按已确认的人次或天数计算。拆分的同一笔费用合并核算。超标时提示核对审批要求，保留原金额。Excel 的合计、结算和科目汇总可直接在 V-Office 预览，备用工作表默认隐藏。

会话应始终使用当前报销编号。发送「发完了」后核对预览，再单独发「确认出单」。更正金额、科目或原件后先重新核对。已登记项目中的同一 20 位数电票即使更换图片或 PDF，也只登记一次。可让助手查看当前账户的报销台账。旧项目打开后运行一次报销 `status` 即可纳入台账。微信文件超过 10 MiB 时，使用原 VOS 账户打开应用并从会话或项目文件下载。


## 接口

VOS 网关入口为 `/app/com.ictrek.zcode/`。浏览器通过 VOS iframe OAuth2
桥取得应用 access token，然后通过 `POST /_vos/session`（相对于此入口）
提交 JSON，字段为 `access_token`（必填非空字符串）和 `expires_in`（可选
秒数，服务端将值限制在 1–900 秒，默认 900）。成功时返回 `same`
（当前浏览器是否仍是同一会话）和 `expires_in`，同时设置 HttpOnly
会话 Cookie。浏览器请求须发送同源 Origin。400 表示请求格式错误，
401 表示认证失败，403 表示 Origin 或内容类型不符合要求，413 表示请求
超过 16 KiB，503 表示 VOS 或应用运行时暂不可用。失败响应为
`{"error":"错误标识"}`。从 VOS 重新打开应用可恢复登录。

`GET /api/server-info` 和 `WebSocket /ws`（均相对于应用入口）供
ZCode Web 使用，要求同一 Cookie，且 WebSocket 要求同源 Origin。
`GET /_vos/health` 无需登录，返回 `{"status":"ok"}`。V-Scheduler
模型请求与 V-Office 技能使用账户运行时的内部凭据，由应用转交同一
VOS 账户的权限。第三方供应商仍通过 ZCode 的既有接口配置。


同一应用地址下的 `DELETE /_vos/session` 结束当前浏览器会话、关闭关联 WebSocket 并清除 Cookie。请求不带正文，须带同源 `Origin` 和已有 Cookie。会话已过期时也返回 HTTP 204；缺少 Origin 或 Origin 不匹配时返回 HTTP 403 和 `{"error":"invalid_origin_or_content_type"}`。VOS 切换账户或退出登录时会调用此接口。项目、模型供应商配置和机器人数据归创建它们的 VOS 账户。

## VOS 运维入口

从「模型连接 → VOS 运维」进入，VOS 系统管理员点击「授权诊断」，即可查看应用状态、日志、端口归属、计算节点和部署异常。修复操作先预览目标，再在 60 秒内确认。「结束诊断」或关闭面板可撤销授权。

浏览器接口基址为 `/app/com.ictrek.zcode/_vos/ops`。请求需要 zcode 的 VOS 会话 Cookie 和 `X-VH-Ops: 1`，授权后还需发送 `X-VH-Ops-Grant`。POST 须使用同源 Origin 和 `Content-Type: application/json`。

| 方法与路径 | 输入和输出 |
|---|---|
| POST /authorize | 请求 `{}`。返回 `grant`（不透明字符串）及 `expiresIn: 900`（秒），并替换同一会话的先前授权。 |
| POST /close | 请求 `{}`。撤销此授权及其待确认操作，返回 `closed: true`。 |
| GET /inventory | 无参数。返回 `apps`、`containers`、`publishedPorts`、`unusedImages`、`unreferencedTaggedImages` 五个数组，无结果时为空数组。 |
| GET /status | 必填查询参数 `id` 为应用 ID，最多 128 字符，字母或数字开头，其余还可用点、下划线和连字符。返回 `appId`、`version`、`state`、`lastError` 和 `workflow`。 |
| GET /logs | 必填查询参数 `id` 为 64 位小写十六进制完整容器 ID。可选 `since` 与 `until`（RFC 3339 时间或如 `30m` 的相对时长）、`after`（RFC 3339 游标：轮询时回传上次响应的 `next`，只返回更晚的记录，与 `since` 互斥）、`pattern`（不超过 200 字符的不区分大小写正则）与 `context`（0–50，每条命中记录前后附带的记录数）。时间窗与游标以 unix 秒（各留一秒余量）作为 `since`/`until` 传给 Docker（本部署的 daemon 拒绝 RFC 3339），`pattern` 与 `context` 由网关按记录过滤；记录以时间戳开头，多行输出（如栈追踪）并入同一条记录。返回 `id`、按记录重组的 `text`，以及 `scanned`、`returned`、`first`、`last`、`next`（下次轮询的游标；没有更晚记录时保持不变）和布尔 `truncated`；超过 300 条记录返回最早一批并置 `truncated`。带任一过滤参数或游标时扫描窗从 150 行放宽到 1000 行。 |
| GET /app-logs | 必填查询参数 `appId` 为应用 ID，其余参数同 /logs。返回该应用 compose 栈全部容器按时间戳交错合并的一条时间线，每条记录以容器名作前缀。返回 `appId`、`containers`（容器名数组）、合并后的 `text`，以及与 /logs 同语义的 `scanned`、`returned`、`first`、`last`、`next` 和布尔 `truncated`。应用不在清单或栈内无可见容器返回 404。 |
| GET /diagnose | 必填查询参数 `id` 为完整容器 ID。返回 `id`、`name`、`image`、`stack`、`state` 与 `logs`。`state` 含 `status`、`running`、`restarting`、`oomKilled`、`exitCode`、`error`、`startedAt`、`finishedAt`、`restartCount` 和 `health`（`status`、`failingStreak`、最近最多三次 `recent`，各含 `start`、`end`、`exitCode`、`output`）；无健康检查时 `health` 为 null。`logs` 含 `scanned`、`first`、`last` 与折叠后的 `errors`（每条含 `count`、`first`、`last`、`sample`，最多 40 条）。容器不可见返回 404；Docker 元数据缺失返回 409 `target-changed`。 |
| POST /preview | 必填字符串 `action` 和 `id`。支持 `restart`（应用 ID）、`remove-container`（完整容器 ID）、`stop-container`（完整容器 ID）、`remove-image`（`sha256:` 加 64 位小写十六进制）。返回 `confirmation`（不透明字符串）、`expiresIn: 60`、`action`、`targetId`、`target`（相应清单条目）。每个授权同时只有一个预览。 |
| POST /execute | 必填字符串 `confirmation` 和 `targetId`。核对具体对象后提交预览中的确认码和完整 ID。返回 `action`、`id` 和 `taskId`（重启任务 ID，清理时为 null）。受理重启后可重新查看应用状态。确认码单次使用，失败后应重新查看状态及预览。 |

节点和部署诊断使用 `GET /nodes`、`/nodes/apps`、`/nodes/diagnose`、`/backends`、`/backend-diagnose`、`/backend-logs`、`/deployments` 与 `/issues`。通过 `/preview` 向节点、后端或部署提交操作时，使用清单对应 ID。支持的操作还包括 `node-rescan`、`node-drain`、`node-undrain`、`node-revoke`、`backend-start`、`backend-stop`、`deployment-start`、`deployment-stop`。每次请求都会校验 VOS 管理员身份，执行前会再次校验目标。HTTP 401 表示需登录，403 表示权限不足或授权失效，409 表示目标或确认已过期。
