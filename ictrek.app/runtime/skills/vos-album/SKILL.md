---
name: vos-album
description: Browse, search and download photos in the active VOS user's AI Album.
---

The gateway uses the active VOS identity to obtain a key when AI Album allows
zcode to exchange it. If automatic access is unavailable or lacks permissions,
use **Model connections → Connect AI Album** to save an AI Album key for this
account. Guide the user to enter it in the dialog and keep credentials out of the conversation.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /album/albums
printf '%s\n' '{"query":"photos of the sea"}' > photo-search.json
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs POST /album/search/smart json photo-search.json
```

Use a result identifier from the search for `GET /album/assets/<id>`. To save
a photo from `GET /album/assets/<id>/original`, pass `download <output-file>`.
Source collections and results always belong to the authorized VOS account.
