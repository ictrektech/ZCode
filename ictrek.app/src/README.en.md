# zcode __APP_VERSION__

Open zcode from the VOS App Drawer. It signs in using the active VOS account.
Choose an authorized V-Scheduler model from the workspace model picker, or add
a third-party provider in **Settings → Model Providers**. The V-Scheduler list
follows the account's model permissions. Sign in separately from the account
menu when you need an official ZCode service.

Choose **Follow VOS** or a fixed language in **Settings → General → Language**.
The project's files and workspace use the storage location selected when
installing the app. Review the scope of the project menu's data cleanup and
save any files you need to keep.

Open **Plugin Marketplace** from the workspace sidebar to browse or install plugins. Ask for the
documents in VOS **My Documents** to use the bundled `vos-office` skill. This
requires V-Office and access for the active VOS account.

Choose **Manage Bots** from the account menu to configure Feishu, Lark,
Telegram or Weixin. After pairing, select the workspaces the bot may use.
A bot using V-Scheduler needs an active VOS session. After restarting the app,
open zcode from VOS to start your account runtime.

## API

The VOS entry point is `/app/com.ictrek.zcode/`. The browser obtains an
application access token with the VOS iframe OAuth2 bridge and submits JSON to
`POST /_vos/session` relative to that entry. The body takes `access_token`
(required nonempty string) and `expires_in` (optional seconds, clamped to
1–900, default 900). Success returns `same` (whether the browser kept the same
session) and `expires_in`, and sets an HttpOnly session cookie. Requests
require a same-origin Origin. HTTP 400 indicates an invalid request, 401 failed
authentication, 403 an invalid Origin or content type, 413 a request larger
than 16 KiB, and 503 a temporarily unavailable VOS or application runtime.
Errors return `{"error":"error_identifier"}`. Reopen the app from VOS to
restore authentication.

`GET /api/server-info` and `WebSocket /ws` are used by the ZCode Web client,
relative to the app entry. Both require the session cookie. WebSocket also
requires a same-origin Origin. `GET /_vos/health` returns `{"status":"ok"}`
without authentication. The V-Scheduler model proxy and V-Office skill use an
internal account runtime credential. The gateway applies the active VOS
account's permissions. Third-party providers use the existing ZCode settings.


`DELETE /_vos/session` at the same base ends the current browser session, closes its WebSockets and clears the cookie. Send a same-origin `Origin` and the cookie when present. The endpoint takes no body. It returns HTTP 204 even when the session has already expired, or HTTP 403 with `{"error":"invalid_origin_or_content_type"}` for a foreign or missing Origin. Changing accounts or signing out in VOS triggers this operation. Projects, provider configuration and bot data belong to the VOS account that created them.
