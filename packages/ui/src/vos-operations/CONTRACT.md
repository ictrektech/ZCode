# VOS operations

The account menu mounts `VosOpsSection` inside a dialog. The panel opens and closes the
current browser session’s diagnostic grant and renders the authorized inventory and
repair preview. The gateway authorizes the VOS administrator and checks repair
eligibility and confirmation independently.

## Composer entry

In VOS, the composer permissions menu also opens the existing
`VosConversationOps` panel. The menu action leaves the agent permission and
Plan selection intact. A draft without a session shows how to start a
conversation and issues no operations requests. Closing the panel keeps the
current grant until explicit revocation or expiry. Changing conversations
closes the panel and aborts its status reads.

```mermaid
sequenceDiagram
  actor Admin
  participant Composer
  participant Panel as VosConversationOps
  participant Gateway as VOS gateway
  Admin->>Composer: Select VOS operations
  Composer->>Panel: Mount for current session ID
  Panel->>Gateway: Read conversation authorization
  Admin->>Panel: Authorize or confirm a repair
  Panel->>Gateway: Submit existing session-scoped command
  Gateway-->>Panel: Authorized state or error
```

Browser acceptance covers opening the item on a draft, opening it in an
existing conversation, granting and revoking diagnostic access, preserving
the current composer permission, and keeping the grant isolated from another
conversation. Standalone ZCode does not expose the item.
