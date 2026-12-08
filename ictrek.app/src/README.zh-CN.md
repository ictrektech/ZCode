# zcode __APP_VERSION__

从 VOS 应用抽屉打开 zcode。应用使用当前 VOS 账户登录。进入工作区后，
可在模型选择器中选择 V-Scheduler 已授权的模型，或在「设置 → 模型
供应商」里添加第三方供应商。V-Scheduler 模型列表按账户权限更新。
需要使用 ZCode 官方在线服务时，可从账户菜单单独登录。

在「设置 → 通用 → 语言」中选择「跟随 VOS」或指定一种语言。项目与
工作区保存在应用安装时选择的 VOS 存储位置。使用项目菜单中的数据
清理操作前，请先确认删除范围并保存需要保留的文件。

从工作区左侧的「插件市场」浏览或安装插件。在任务里请求列出 VOS「我的文档」
可以使用自带的 `vos-office` 技能。此功能需要安装 V-Office，并且当前
VOS 账户可访问它。

在账户菜单中选择「管理机器人」，可配置飞书、Lark、Telegram 或微信。
完成配对后设置机器人可访问的工作区。使用 V-Scheduler 模型的机器人
需要有效的 VOS 会话。应用重启后，从 VOS 重新打开 zcode 可启动账户运行时。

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
