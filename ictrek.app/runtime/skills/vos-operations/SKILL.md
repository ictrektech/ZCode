---
name: vos-operations
description: Diagnose VOS applications, nodes, and inference deployments, and propose a repair for the administrator to confirm in zcode.
---

Ask the administrator to authorize the current conversation in **Model connections → VOS operations**. Access lasts 15 minutes. Diagnostic commands use the current task automatically.

```sh
node /usr/local/lib/zcode/vos-skills/vos-operations/operations.mjs issues
node /usr/local/lib/zcode/vos-skills/vos-operations/operations.mjs inventory
node /usr/local/lib/zcode/vos-skills/vos-operations/operations.mjs 'status?id=com.example.app'
node /usr/local/lib/zcode/vos-skills/vos-operations/operations.mjs proposal restart com.example.app
```

Read routes are `inventory`, `status`, `logs`, `app-logs`, `diagnose`, `nodes`, `nodes/apps`, `nodes/diagnose`, `backends`, `backend-diagnose`, `backend-logs`, `deployments`, and `issues`. Use IDs from the diagnostic responses. A proposal expires in two minutes. The administrator reviews the operation and exact target inside zcode. Report whether a proposal is pending. An accepted proposal has `executed: false`.

When the administrator also enables **Authorize local application containers**,
use `host-containers`, `host-logs?id=<container-id>` and
`host-diagnose?id=<container-id>` for application containers visible on this
machine. The operations `host-start`, `host-stop`, `host-restart` and
`host-remove` accept an exact full container ID as a proposal. The browser
reviews each proposed action before it can run.
