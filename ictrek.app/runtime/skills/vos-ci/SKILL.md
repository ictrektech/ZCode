---
name: vos-ci
description: Use the current VOS Gitea account to work with repositories and Actions, and diagnose local GARM pools, jobs and runner instances.
---

Use the `vos-gitea` MCP tools to work with repositories, files, branches, issues and pull requests. They use the current VOS account. For Actions and GARM, the runtime calls the installed VOS apps through their known local service names.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/gitea/api/v1/user/repos?limit=20&page=1'
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/gitea/api/v1/repos/<owner>/<repo>/actions/runs?limit=20'
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/gitea/api/v1/repos/<owner>/<repo>/actions/runs/<run-id>/jobs'
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/gitea/api/v1/repos/<owner>/<repo>/actions/runs/<run-id>/logs' download workflow-logs.zip
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/garm/api/v1/pools'
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/garm/api/v1/instances'
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/garm/api/v1/jobs'
```

For a queued job, compare its labels with the repository runners in Gitea and the enabled pools in GARM. Read the selected pool's instances using `GET /garm/api/v1/pools/<pool-id>/instances`. GARM controller, pools, instances and jobs require the VOS system administrator role. Read-only diagnostics are also available from **Model connections → Gitea and GARM**.

Run or retry CI only when requested. List workflows before dispatch, and confirm the repository, workflow, ref and requested inputs with the user if they were omitted. Send a JSON file with required `ref` and optional `inputs` through `POST /gitea/api/v1/repos/<owner>/<repo>/actions/workflows/<workflow>/dispatches`. Retry a known run with the `rerun` or `rerun-failed-jobs` suffix. The Gitea server checks the current user's permissions. Avoid retries after ambiguous network failures until you check the run list. GARM access from this skill is diagnostic; use its VOS app page for changes to the runner pool.
