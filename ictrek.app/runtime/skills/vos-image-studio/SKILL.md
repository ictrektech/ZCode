---
name: vos-image-studio
description: Discover VOS Image Studio models and deployments, generate images or videos using an approved model, and save the job outputs to the current workspace.
---

Use the Image Studio installed on the current VOS node through zcode's account
gateway. Run these commands from the zcode workspace tools, never from the VOS host.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /image-studio/api/v1/models
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /image-studio/api/v1/compute/placements
```

Confirm the requested model and placement before submitting a job. Compare
available providers when the operation incurs an external charge. Use the
selected model's schema for `POST /image-studio/api/v1/generate`, passing the
request as the arguments `json '<request JSON>'`. Use `GET
/image-studio/api/v1/jobs/<job-id>` to poll. Download finished assets from the
output route returned by the job. Supply the arguments `download <output-file>`
to save a result inside the current workspace. Keep job and placement identifiers
in the task result. A missing app or model affects only this integration.
