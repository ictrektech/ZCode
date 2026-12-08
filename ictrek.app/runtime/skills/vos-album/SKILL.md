---
name: vos-album
description: Browse, search and download photos in the active VOS user's AI Album.
---

The account gateway exchanges the active VOS identity for an AI Album key. The
user does not need to retrieve a credential or use the host terminal.

```sh
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs GET /album/albums
node /usr/local/lib/zcode/vos-skills/vos-app-client.mjs POST /album/search/smart json '{"query":"photos of the sea"}'
```

Use a result identifier from the search for `GET /album/assets/<id>`. To save
a photo from `GET /album/assets/<id>/original`, pass `download <output-file>`.
Source collections and results always belong to the authorized VOS account.
