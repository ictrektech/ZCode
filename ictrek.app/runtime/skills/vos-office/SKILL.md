---
name: vos-office
description: List the current VOS account's personal documents in V-Office. Use when the user asks which files they have in VOS My Documents.
---

Run the bundled client:

```sh
node /usr/local/lib/zcode/vos-skills/vos-office/office.mjs list
```

The gateway applies the active VOS account's identity. On HTTP 401, ask the user
to reopen ZCode from VOS. If the V-Office service is unavailable, report the
service error. Summarize only documents returned by the command.
