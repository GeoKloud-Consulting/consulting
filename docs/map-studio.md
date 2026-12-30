# GeoKloud Map Studio

Open research/map.html on a local server. Start with **Load sample**, then choose a template. The sample is synthetic. Save a project before closing or refreshing the page.

## Design a figure

- Add local layers. The top entry draws over the others. Move boundaries above imagery and use a transparent polygon fill to reveal it.
- In **Symbology & labels**, choose a field. Categories support eight values. Graduated and proportional styles use equal intervals, quantiles, Jenks natural breaks or up to seven internal manual breaks. Ties can reduce the class count. Proportional point areas scale with non-negative values. Zero and missing values have no point symbol. Edit individual class names and colours under **Legend**.
- Open **Layout designer**, select an element, drag it or adjust its shift and size. The corner handle scales uniformly. The scale bar and GeoKloud attribution move together. Use separate text and arrow items for callouts. Close the designer to hide the editing outline. Export excludes handles.
- Under **Attributes & spatial tools**, filter or check rows. Checked rows take priority. Enable labels and check one row to reposition its label on a single map. Overlapping labels may still be suppressed. **Full extent** cancels a selection zoom.
- **Extract layer** and **Create clipped layer** add derived layers. Clipping uses a separate polygon layer, including its holes. Lines and multipart features may split into multiple rows. Approximate spherical areas sum individual polygons, counting overlaps separately. Use a suitable projected GIS workflow for survey measurements.

## Layouts

- Thematic and publication maps have one main frame. Publication omits the title banner. Add a caption externally.
- Study area uses a locator. Nested study area provides three extents. Fit to the site and select wider country, regional and district layers as references. Automatic extents are progressively closer views, not administrative boundaries.
- Two-panel, four-panel and satellite layouts use a shared extent. Assign A–D in the layer editor and set captions. Shared layers appear in every panel. For change comparisons use matching classes, colours and units across dates. Assign each raster explicitly if there are more than two.
- Map & statistics shows feature counts for the top classified vector layer, otherwise the first vector. Counts do not measure land area.
- Humanitarian and institutional layouts have distinct header treatments. Use a dated title, the report label, logo and annotations to supply context.

## Files and accuracy

Use **Save project** to keep a local JSON copy of the layers, attributes, styles, annotations, page and raster previews. Keep original imagery separately. The project contains the data and should be shared accordingly. Undo and redo retain up to 24 changes during the session.

Map display uses WGS84 coordinates with a local equirectangular projection. Scale applies at the centre. The optional Natural Earth basemap provides generalised regional context. Supported vector GeoPackage tables use EPSG 4326, 3857 or WGS84 UTM. Transformed exports in metres are projected JSON with CRS metadata. Use WGS84 for standard GeoJSON. Optional import and spatial tools load external JavaScript libraries on demand and need connectivity. No paid service is required.

Choose screen dimensions or a physical sheet under **Page & print**. Print DPI applies to physical sheets. PNG and SVG support transparency. JPEG and PDF use opaque pages. PDF embeds a raster print. SVG retains text and vector geometry with embedded raster images. Raster exports are limited to 40 megapixels and 16,000 pixels per side. For larger formats choose SVG. Check font substitution and readability at the final size.

Inspect **Quality review** before publishing. Its colour-distance and bounding-box checks are heuristics. They cannot verify source accuracy, complete accessibility, measurement suitability or publication compliance.
