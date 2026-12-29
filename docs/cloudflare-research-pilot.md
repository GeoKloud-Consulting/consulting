# GeoKloud research preview

Paper Writer is paused. The default Worker rejects drafting requests before any model call. Old writer bookmarks lead to Research Discovery. The preview opens at /research/index.html.

Deploy a separate workers.dev preview from the consulting repository root, on a Workers Free account. No DNS change, paid plan, external model key or visitor software is required. Check the account plan first. Decline upgrades. The existing site does not start using the Worker automatically.

    node --test tests/cloudflare-research.test.mjs tests/research-paper.test.cjs tests/study.test.cjs
    node worker/stage.cjs
    npx wrangler@4 login
    npx wrangler@4 deploy --config worker/wrangler.toml

## Archived writing pilot

The former interface is recoverable from commit c37ec67. Restoring the UI alone leaves hosted drafting disabled. The Worker requires ENABLE_PAPER_WRITER set to the string "true" and valid AI and quota bindings for a future test. Confirm successful generation before relaunch.
