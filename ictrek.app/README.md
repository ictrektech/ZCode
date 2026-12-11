# zcode VOS build and release

The package includes the source-built Web client, HTTP server and Agent CLI.
VOS supplies sign-in through the iframe bridge. The gateway starts one
workspace process per verified subject. VOS storage mounts at `/data` and
includes the durable account registry, workspace files and ZCode settings.

The account registry, tenant confinement, PKCE fallback, model classification,
App Store tunnel and dependency resolver are adapted from ictrektech/v-harness
at commit `0f62283190` under its MIT license. The V-Office skill follows the
same approach of applying the current user's credential at the gateway. The
[VOS guide](runtime/README.en.md) covers the model connection menu, marketplace
plugins, and links to MCPHub, HybRAG, Image Studio, AI Album and PhotoCraft.
The guide also opens from inside the app. In a conversation, type `@` to
select a HybRAG knowledge base or insert a bundled VOS app skill reference.

The gateway precompresses the packaged JavaScript and CSS at image build time.
Check first load through a slow VOS connection, including the visible reload
action and the sign-in bridge that VOS installs after the iframe loads.

## Release

1. Run `ictrek.app/scripts/update_version.sh --dry-run` on the Git checkout.
2. Synchronize the checkout to the two native build hosts. Build and verify the
   candidate with the following commands. Replace the version with the one
   printed by the script.

   ```sh
   ./build_image.sh --target amd --sheet AMD_with_cuda --version 4.2.0-vos.01 --local-only
   ./build_image.sh --target arm --sheet ARM_without_cuda --version 4.2.0-vos.01 --local-only
   ```

3. Run on each matching host with `--publish-existing` to publish the tested
   image and register its tag in the canonical Feishu sheet. The host needs
   SWR write access and a write-capable `~/.feishu.json`.
4. Run `ictrek.app/scripts/update_version.sh` from the clean checkout. It
   pushes the version commit and trigger tag. CI reads the two exact-version
   images from Feishu, resolves the published optional V-Scheduler dependency,
   and publishes the package to GitHub Releases and the stable VOS App Store.
   CI uses `FEISHU_APP_ID`, `FEISHU_APP_SECRET`, `APPSTORE_IP` and
   `APPSTORE_TOKEN` GitHub Actions secrets.
5. Verify installation on ARM64 and AMD64 VOS and update both application guides.

The upstream version comes from `package.json`. VOS releases increment
`-vos.01` through `-vos.99` for that version. A new upstream version resets the
counter.

## Validation

Run the Dockerfile's `typecheck` and `lint` targets on a build host. For the
runtime smoke, run `node ictrek.app/scripts/runtime-smoke.mjs fixture` on an
isolated test network and point the candidate's `VOS_OIDC_USERINFO_URL` and
`V_SCHEDULER_URL` at that fixture. Then run the script with the candidate HTTP
origin. Use a fresh test storage directory and the tenant confinement settings
from `src/docker-compose.yml`. Repeat installed acceptance with actual VOS
accounts and models as described in the [VOS specification](../specs/vos/README.md).

The Slack, QQ and WhatsApp channel icons use the paths in dsh-im revision
`9642128415adbc15475e4c03fe6a77c2ae4b08c9`. QQ and WhatsApp marks use Simple
Icons path data under CC0 1.0. Product marks identify their respective services.
The dsh-im notice ships in `runtime/LICENSE-dsh-im`.
