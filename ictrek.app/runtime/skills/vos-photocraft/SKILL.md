---
name: vos-photocraft
description: Browse authorized projects and storage volumes in the separate VOS PhotoCraft application. Use for access to files saved by that app.
---

Use the VOS PhotoCraft file service through the account gateway. The local
PhotoCraft editor plugin stores its work within the current zcode workspace.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /photocraft/volumes
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /photocraft/index
```

Use only identifiers and paths returned by the storage service. A missing
PhotoCraft VOS app affects remote storage access; the editor plugin can still
work with files in the zcode project.
