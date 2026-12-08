---
name: vos-hybrag
description: Find VOS HybRAG knowledge bases and search their indexed documents using the current VOS account.
---

List the knowledge bases visible to the current VOS account.

```sh
node /usr/local/lib/zcode/vos-skills/vos-hybrag/hybrag.mjs list
```

Use a knowledge base returned by that command. Search with the user's query.

```sh
node /usr/local/lib/zcode/vos-skills/vos-hybrag/hybrag.mjs search "<knowledge-base-id>" "<query>"
```

Cite the documents returned by the search. If the service returns 401, reopen
zcode from VOS. If it is unavailable, check that HybRAG is running on the same
VOS node. The client uses read-only search and the current account's permissions.
