# GeoKloud Research & Intelligence Centre — preview

This feature branch adds a standalone, multi-page public research workspace at `/research/` to the Consulting holding site. It does not change the Academy or add a database, account system, paid model API or public document storage.

## Navigation

- `/research/` — overview
- `/research/capabilities.html` — research capabilities
- `/research/tools.html` — dedicated tool directory
- `/research/paper.html`, `planner.html`, `doi.html`, `imagery.html`, `similarity.html` and `map.html` — independent workspaces
- `/research/approach.html` — research approach
- `/research/enquiry.html` — project enquiry

Navigation uses ordinary links rather than in-page tabs, so pages can be bookmarked or opened in new tabs. The planner may preselect an allowlisted focus from the URL. Choosing “Use for enquiry” explicitly transfers the brief using same-tab session storage (five-minute validity, removed upon reading). No brief content appears in URLs. If storage is blocked, download the brief and paste the summary manually.

## Overview scroll experience

The Overview uses three conceptual aerial landscapes, overlaid text and a small, native-scroll parallax enhancement. The city and field backgrounds are lazy-loaded, compressed local WebP images (about 0.5 MB combined). They are generated illustrations, not actual satellite observations, and their illustrative origin is documented on the Methods & Sources page rather than on the slides. No remote image feed, scroll library or new hosting service is involved. On desktop (980px wide, 650px high and above), the major sections snap to viewport-sized slides, with one-slide wheel paging and side navigation. The company header stays visible. Tall sections, smaller screens and reduced-motion mode retain natural scrolling as needed. The main research tools and other pages keep their static layouts. The animation respects reduced-motion preferences; without JavaScript, the image backgrounds and all content remain available.

## Run and check

From the repository root, run `node --test tests/research-tools.test.cjs tests/map-studio.test.cjs tests/overview-scroll.test.cjs tests/overview-deck.test.cjs`, then `npx --yes http-server . -p 8000 -c-1`. Visit http://localhost:8000/research/ (or use another available local HTTP server).

- Overview: scroll up and down through the slide sections, test side indicators and links, review text legibility, mobile layout and reduced-motion mode.
- Planner: test each research focus; inspect and download the guided methodology, then prepare an enquiry.
- DOI: try `10.1038/nature14539` and a deliberately incorrect DOI; verify source metadata against the publisher record.
- Imagery: load the Abuja example, search, and confirm the actual provider asset links; try the available preview, download a public HTTPS asset, and export the scene asset manifest. AWS/S3 assets may incur charges and are not automatically downloaded.
- Similarity: compare identical and unrelated text; confirm asymmetric coverage and that clearing removes displayed results.
- Map studio: load the explicitly labelled synthetic sample, edit title/source/style/legend, export PNG, clear it, then try a small WGS84 GeoJSON layer. If a local EPSG:4326 PNG/JPEG is available, add it with known north-up bounds and verify alignment. From imagery search, transfer returned catalogue bounding boxes (not pixel imagery).
- Enquiry: prepare a draft; confirm nothing is sent until the visitor sends it through their own email application.
- Check page links, active navigation, keyboard navigation, forms and the planner-to-enquiry transfer, narrow phone screens and desktop layouts.

Automated tests mock public APIs. Live-browser CORS, external service availability and rendering should be smoke-tested before publication. Public APIs receive only a DOI or catalogue query, not the user's draft text, expected reference fields or enquiry. No search corpus or server file upload is connected. Map studio processes local files inside the browser; scene metadata transfer uses one-use, same-tab session storage. Similarity is directional exact eight-word coverage, not a verdict of plagiarism or an estimate of AI authorship.

## Review of candidate repositories

- [Research Agent Skills](https://github.com/KingsleyAMANKWE/research-agent-skills): specialist workflow and quality-control guidance for research planning, evidence screening, citation verification and funding opportunities. The reviewed repository supplies an MIT licence; preserve required attribution if incorporating code.
- [GeoAI](https://github.com/KingsleyAMANKWE/geoai-gkc): spatial workflow agent, STAC discovery, reproducible pipeline validation/execution, raster/vector analysis, segmentation, change detection and spatial validation. The reviewed repository supplies an MIT licence; preserve required attribution if incorporating code.
- [Plagiarism detection](https://github.com/KingsleyAMANKWE/plagiarism-detection): lexical fingerprints, semantic matching, document extraction/OCR, local models, cross-batch retrieval and report generation. No root LICENSE was found in the reviewed repository. Do not copy source code, UI or assets until reuse rights are established. The browser comparison is independently implemented using an ordinary exact-word sequence method.

The preview does not run or import any of the reviewed repositories. Its public APIs are [Crossref](https://api.crossref.org/), [DataCite](https://api.datacite.org/) and [Earth Search](https://earth-search.aws.element84.com/v1/). Metadata discovery is not research verification or spatial analysis.

## Map studio: deliberately lightweight

The map editor supports GeoJSON (WGS84, up to 4 MB, 500 features and 30,000 coordinate positions) and optional north-up local PNG/JPEG results with manually supplied EPSG:4326 bounds (15 MB, 20 megapixels). Point, line and polygon geometries are supported. Users can customise title, source, colour, category legend, opacity, stroke, background and coordinate grid, then download a 1800 × 1200 PNG layout. Raster legend entries are supplied by the user. The map uses a centre-latitude equirectangular preview with an **approximate** scale bar; not a precision cartographic projection, interactive basemap, georeferenced output or a raster analysis engine. Dateline-crossing and polar extents are rejected. The illustrative sample is synthetic and labelled.

Earth Search scene bounding boxes are taken from actual STAC metadata; some catalogue scenes do not provide a usable bbox, in which case they cannot be transferred. These rectangles are not actual pixel results or exact scene footprint geometry. The imagery workspace separately preserves returned STAC file URLs, exposes available provider previews, public HTTPS imagery and individual spectral-band links, and exports a JSON asset manifest. It does not synthesize raster results, proxy downloads, crop imagery or access requester-pays buckets automatically. Depending on provider headers, a file link may open in a new tab; use Save link as if necessary. Live file availability and browser access need a smoke test; the automated catalogue tests use mocked responses. No additional billing, database, object storage, GPU, model call, remote basemap or map tile server is required.

## Future Earth Engine integration (deferred)

[Google Earth Engine API fork](https://github.com/KingsleyAMANKWE/earthengine-api) supplies Python and JavaScript client libraries under Apache-2.0, not the Earth Engine processing service itself. A future authenticated server-side worker will need an authorised, registered Google Cloud project (and appropriate commercial-use billing/plan for GeoKloud client work). Do not embed keys or reusable tokens in frontend source. Start with bounded, approved jobs and reviewed visualisation/exports; [authentication](https://developers.google.com/earth-engine/guides/auth) and [image visualisation](https://developers.google.com/earth-engine/guides/image_visualization) document the provider requirements. No Earth Engine computation or account integration is included in this release.

## Local paper writing (optional)

The Paper writer is connected to an actual local language model through a small Node HTTP bridge. No paid API or hosted model is configured. The public page can search Crossref for publications and open original DOI links, but cannot generate a paper unless a local writing service is available. Source metadata is not evidence: read the original documents, then enter evidence notes.

1. Install Ollama from https://ollama.com/download on the workstation.
2. In PowerShell, run `ollama pull qwen2.5:7b`. This is a multi-gigabyte model download, requiring sufficient disk space and memory. For a smaller model, run `ollama pull qwen2.5:3b` and set `$env:GK_RESEARCH_MODEL = "qwen2.5:3b"` before starting the bridge. Model quality and speed depend on available hardware.
3. Stop the previous static server if it is using port 8000. From the repository root run `node scripts/research-local-server.cjs`. Open http://127.0.0.1:8000/research/paper.html. The bridge binds only to loopback and never installs models or sends manuscripts to a cloud model.
4. Enter the actual research objective, methods, findings and source notes (one source per line: reference or DOI | evidence). Choose a section or a complete structured draft. The writing engine is instructed to cite only supplied identifiers and mark missing evidence; this is not a guarantee against fabricated content. Review every claim and citation. Longer manuscripts should be generated section by section. Edit, copy or download Markdown with the supplied source register.
5. Test with non-confidential sample inputs. Automated checks use a mock model, not an installed Ollama instance, so verify actual output quality, memory and timing on the workstation before relying on it. Only search keywords are transmitted to Crossref. No manuscript storage or project accounts are added.

Run `node --test tests/research-paper.test.cjs` to check the local model request, origin controls, evidence input, and export.

## Proposed full private assistant (deferred)

1. An orchestrator classifies a research task, plans an explicit workflow and calls only approved specialist tools.
2. Evidence retrieval records query, source URL/DOI, access date, relevant excerpts, and uncertainty. A reviewer checks claim-to-source support.
3. Geospatial workers run versioned, bounded pipelines with an isolated job environment, cost/compute limits, provenance, spatial validation and analyst approval.
4. A research integrity worker can separately report exact overlap and candidate semantic similarity against user-authorised sources. Never treat similarity or AI-detection scores as misconduct determinations. Validate false positives on relevant research samples and assess licensing before adoption.
5. Access-scoped client projects, explicit consent for document processing, deletion/retention policies, audit records and reviewed exports are prerequisites before real client documents are accepted.
6. Benchmark the system on representative geospatial, literature and consulting cases: citation accuracy, reproducibility, analytical quality, false positives, response times and cost. No comparative superiority claim until results support it.

The three Overview illustrations are generated concept imagery, not measured satellite data.




