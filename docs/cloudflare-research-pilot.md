# GeoKloud research pilot

Deploy a separate workers.dev preview from the consulting repository root, on a Workers Free account. No DNS change, paid plan, external model key or visitor software is required. Check the account plan first. Decline upgrades. The existing site does not start using the Worker automatically.

    node --test tests/cloudflare-research.test.mjs tests/research-paper.test.cjs tests/study.test.cjs
    node worker/stage.cjs
    npx wrangler@4 login
    npx wrangler@4 deploy --config worker/wrangler.toml

Open the printed URL at /research/paper.html. Check /api/research/health for the configured bindings. Readiness does not prove a successful model call. Run the Nigeria flood example with public input. Confirm a Cloudflare draft, cited sources and a valid ZIP. Compare the generated claims with the original publications. Try a different topic. Confirm that an unavailable model offers sources only. The manual writing form accepts verified notes if Europe PMC returns nothing.

The browser sends search terms to Europe PMC, and searches Earth Search for the Yola case. Cloudflare processes the research request and evidence when generating text. Do not send confidential data. The Worker keeps the latest active UTC day's counters and daily hashed network addresses in a single SQLite-backed Durable Object, replacing the record on the next active day. It does not save manuscripts. Limits are two attempts per public IP and ten overall per UTC day, including failed generation attempts. These pilot limits do not identify individuals or guarantee any number of successful papers. The free account's pooled AI allowance may run out first. Do not enable paid billing or prepaid routing for a free pilot.

This is a draft and evidence discovery tool. The flood snapshot is through 20 October 2026. Yola scene links are candidates, not processed flood extents. Other topics use abstract retrieval. Review compares exact eight-word matches with the available notes and excerpts only. No full-text plagiarism service, AI detector or automated raster analysis is connected.
