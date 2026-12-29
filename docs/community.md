# Opportunities and impact

Preview from the repository root with a static HTTP server. Open /opportunities/index.html and /impact/index.html. Run node --test tests/community.test.cjs. Both pages also ship in the staged research Worker after staging and redeploying.

## Opportunity refresh

The initial public snapshot is dated 29 December 2026. No live Google Sheet permissions or automation changes are required for this preview. Deadlines before the current Lagos date are hidden. Confirm closing times with the listing owner. A link check means the tracker recorded success, not independent confirmation of eligibility or continued availability.

To enable daily updates without publishing the private tracker:

1. Create a Google Apps Script project under the tracker owner's account. Copy scripts/opportunity-feed.gs and opportunities/tracker.js into two separate script files. Set the script property TRACKER_ID to the existing spreadsheet ID. Use ISO yyyy-MM-dd display formatting on the three date columns.
2. Check the Open Opportunities header row and publication rules in tracker.js. Only mark material approved for public distribution Published. A link check must be ok or ok 200. Never put private material into a public description. For public links remove personal tokens. Metadata, evidence notes, requirements and change notes are not exported.
3. Deploy the script as a web app executing as owner with anonymous read access only to its filtered output. Test the /exec response in a signed-out browser. Do not share the underlying sheet. Test browser cross-origin access before relying on the feed.
4. Set feed in opportunities/app.js to the public /exec URL and redeploy the site. Confirm the date reads Tracker refreshed. Reopening the page reads the latest published rows. If the endpoint fails the dated snapshot appears instead. For urgent withdrawals also remove the listing from the fallback snapshot. Refresh the snapshot periodically by saving the filtered JSON as opportunities/listings.json.
5. Sponsorship enquiries are email drafts. Review the official source, pricing, dates and disclosure before accepting a campaign. No payment, guaranteed placement or sponsored ranking is enabled.

## Annual impact close

Record aggregate programme participations in impact/records.json. The initial snapshot comes from the Academy homepage country data (window.GK_COUNTRIES) and the separately published headline. Reconcile these with programme registers before using the figures for a proposal. Do not treat attendance as completion, or add up programme entries to claim unique people.

For each outcome add a nonnegative integer value, verifiedOn (ISO date) and evidence (public HTTPS report URL) after review. Keep individual-level records, employment confirmations and private evidence off the public site. Count completions against approved completion records, volunteer hours against validated logs, projects against accepted deliverables, and paid placements against confirmed paid work. Deduplicate people within a reporting year for the employment measure. Before starting a new year archive records.json under a dated filename, export CSV and print the annual view. The page reads the current reporting year only.
