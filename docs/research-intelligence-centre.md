# GeoKloud Research & Intelligence Centre — preview

This feature branch adds a standalone, multi-page public research workspace at `/research/` to the Consulting holding site. It does not change the Academy or add a database, account system, paid model API or public document storage.

## Navigation

- `/research/` — overview
- `/research/capabilities.html` — research capabilities
- `/research/tools.html` — dedicated tool directory
- `/research/planner.html`, `doi.html`, `imagery.html` and `similarity.html` — independent workspaces
- `/research/approach.html` — research approach
- `/research/enquiry.html` — project enquiry

Navigation uses ordinary links rather than in-page tabs, so pages can be bookmarked or opened in new tabs. The planner may preselect an allowlisted focus from the URL. Choosing “Use for enquiry” explicitly transfers the brief using same-tab session storage (five-minute validity, removed upon reading). No brief content appears in URLs. If storage is blocked, download the brief and paste the summary manually.

## Run and check

From the repository root, run `node --test tests/research-tools.test.cjs`, then `python -m http.server 8000`. Visit http://localhost:8000/research/ (or use another available local HTTP server).

- Planner: test each research focus; inspect and download the guided methodology, then prepare an enquiry.
- DOI: try `10.1038/nature14539` and a deliberately incorrect DOI; verify source metadata against the publisher record.
- Imagery: load the Abuja example, search, and confirm catalogue record links.
- Similarity: compare identical and unrelated text; confirm asymmetric coverage and that clearing removes displayed results.
- Enquiry: prepare a draft; confirm nothing is sent until the visitor sends it through their own email application.
- Check page links, active navigation, keyboard navigation, forms and the planner-to-enquiry transfer, narrow phone screens and desktop layouts.

Automated tests mock public APIs. Live-browser CORS, external service availability and rendering should be smoke-tested before publication. Public APIs receive only a DOI or catalogue query, not the user's draft text, expected reference fields or enquiry. No search corpus or file upload is connected. Similarity is directional exact eight-word coverage, not a verdict of plagiarism or an estimate of AI authorship.

## Review of candidate repositories

- [Research Agent Skills](https://github.com/KingsleyAMANKWE/research-agent-skills): specialist workflow and quality-control guidance for research planning, evidence screening, citation verification and funding opportunities. The reviewed repository supplies an MIT licence; preserve required attribution if incorporating code.
- [GeoAI](https://github.com/KingsleyAMANKWE/geoai-gkc): spatial workflow agent, STAC discovery, reproducible pipeline validation/execution, raster/vector analysis, segmentation, change detection and spatial validation. The reviewed repository supplies an MIT licence; preserve required attribution if incorporating code.
- [Plagiarism detection](https://github.com/KingsleyAMANKWE/plagiarism-detection): lexical fingerprints, semantic matching, document extraction/OCR, local models, cross-batch retrieval and report generation. No root LICENSE was found in the reviewed repository. Do not copy source code, UI or assets until reuse rights are established. The browser comparison is independently implemented using an ordinary exact-word sequence method.

The preview does not run or import any of the three repositories. Its public APIs are [Crossref](https://api.crossref.org/), [DataCite](https://api.datacite.org/) and [Earth Search](https://earth-search.aws.element84.com/v1/). Metadata discovery is not research verification or spatial analysis.

## Proposed private assistant

1. An orchestrator classifies a research task, plans an explicit workflow and calls only approved specialist tools.
2. Evidence retrieval records query, source URL/DOI, access date, relevant excerpts, and uncertainty. A reviewer checks claim-to-source support.
3. Geospatial workers run versioned, bounded pipelines with an isolated job environment, cost/compute limits, provenance, spatial validation and analyst approval.
4. A research integrity worker can separately report exact overlap and candidate semantic similarity against user-authorised sources. Never treat similarity or AI-detection scores as misconduct determinations. Validate false positives on relevant research samples and assess licensing before adoption.
5. Access-scoped client projects, explicit consent for document processing, deletion/retention policies, audit records and reviewed exports are prerequisites before real client documents are accepted.
6. Benchmark the system on representative geospatial, literature and consulting cases: citation accuracy, reproducibility, analytical quality, false positives, response times and cost. No comparative superiority claim until results support it.

The hero illustration is generated concept imagery, not measured satellite data.
