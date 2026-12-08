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

Use the same authorized document name for a download or upload. For a read,
specify a new output filename in the current zcode workspace. For a write,
use the intended document name and file type. Confirm any replacement or
deletion the user has not explicitly requested.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET '/office/api/v1/files/<encoded-name>' download output.docx
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs PUT '/office/api/v1/files/<encoded-name>' upload output.docx application/vnd.openxmlformats-officedocument.wordprocessingml.document
```
