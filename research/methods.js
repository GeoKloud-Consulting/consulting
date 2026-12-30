(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.GKResearch;
const suite=typeof module==='object'?require('./suite.js'):root.GKSuite;
// Only fixed catalogue URLs are rendered. Free text stays in the brief.
const catalogue=[
 ['Satellite','USGS EarthExplorer · Landsat Collection 2 Level-2','https://earthexplorer.usgs.gov/','optical'],
 ['Temperature','USGS surface temperature product guide','https://www.usgs.gov/landsat-missions/landsat-collection-2-surface-temperature','thermal'],
 ['Production','FAOSTAT · national crop and livestock statistics','https://www.fao.org/faostat/en/','agriculture'],
 ['Health','WHO Global Health Observatory · population indicators','https://www.who.int/data/gho','health'],
 ['Economy','World Bank · World Development Indicators','https://databank.worldbank.org/source/world-development-indicators','economics'],
 ['Surveys','World Bank Microdata Library · check access and sampling documentation','https://microdata.worldbank.org/index.php/home','social economics'],
 ['Climate','Copernicus ERA5 · hourly reanalysis from 1940','https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels','climate'],
 ['Literature','OpenAlex · scholarly works','https://openalex.org/','literature'],
 ...suite.datasets.filter(([,title,url])=>url.startsWith('https://') && !/Nigeria flood impact/.test(title))
];
const areas={
 'land-cover':'Land-cover change',flood:'Flood extent and exposure',buildings:'Building and infrastructure mapping',
 vegetation:'Vegetation and agricultural monitoring',literature:'Literature and evidence review',proposal:'Proposal and policy research'
};
const suggestions=[...Object.values(areas),'Urban hydrology and flood risk assessment','Rainfall variability','Drought and climate adaptation','Urban heat islands','Watershed management','Habitat suitability','Coastal erosion','Transport accessibility','Public health','Agriculture','Economics','Social sciences','Climate variability','Education','Food security','Energy access','Environmental economics','Social policy','Disaster resilience','Gender and inclusion'];
// Each approach supplies its own evidence, procedure, validity check and dataset tags.
const presets=[
 ['Urban hydrology','Surveyed ground levels, drainage network and outfall levels, infiltration measurements, impervious fractions, sub-hourly rainfall and observed flow hydrographs','Delineate contributing subcatchments beyond administrative limits. Check culverts, drain dimensions, inverts and flow directions in the field. Route event runoff through the drainage network and test blockage and downstream water-level scenarios.','Calibrate against observed storms, then test separate events for runoff volume, peak discharge and peak timing. Check mass balance and time-step sensitivity.','rainfall hydrology'],
 ['Flood hazard assessment','Terrain and channel surveys, dated high-water marks, flood outlines and design-event probabilities or documented hazard maps','Identify the flood mechanism. Obtain or model depths, extent and velocities by scenario. State the probability basis for each scenario and keep observed events separate from design events.','Compare independent flood outlines and measured depths with model outputs. Report depth error and sensitivity to terrain, roughness and boundary conditions.','flood'],
 ['Flood risk assessment','Local damage and disruption records, vulnerability curves by asset type, coping capacity and documented hazard likelihoods','Link exposed assets and people to local vulnerability evidence. Estimate consequences for each scenario and compare priorities across likelihoods. If probabilities or damage data are unavailable, report scenario impacts or qualitative priorities with evidence gaps.','Test classifications against independent impact records. Vary vulnerability assumptions and hazard inputs, and flag locations whose ranking changes.','population flood'],
 ['Radar change detection','Matched Sentinel-1 scenes and permanent water masks','Align pre-event and event scenes by orbit and polarisation. Compare backscatter and exclude radar shadow and persistent water.','Test thresholds against independent event observations.','flood'],
 ['Exposure analysis','Dated hazard footprints and geocoded population or asset data','Harmonise dates and geometry. Intersect footprints with assets and summarise exposed counts by zone.','Check duplicates and boundary effects. Keep exposure separate from confirmed losses.','flood population'],
 ['Vegetation monitoring','Seasonal reflectance composites and field plots','Mask clouds and compare vegetation indices for matched seasons.','Check sensitivity to rainfall, phenology and mixed pixels.','vegetation'],
 ['Land-cover classification','Harmonised imagery and labelled samples','Label training sites for each class and date. Fit a classifier such as Random Forest using reflectance and suitable indices. Tune on spatially separated folds and reserve independent sites for final validation.','Use independent test data and report class-specific errors.','land-cover'],
 ['Change detection','Two comparable maps or calibrated image series','Align dates, grids and class definitions. Summarise transitions and stable areas.','Quantify errors from both input maps.','land-cover'],
 ['Spatial interpolation','Geocoded observations with consistent units','Compare IDW and kriging on common prediction locations.','Use spatially blocked validation and report bias and RMSE.','rainfall'],
 ['Time-series analysis','Repeated, dated measurements and metadata on breaks','Inspect gaps, seasonality and changes in measurement methods. Estimate trends over comparable periods.','Check autocorrelation and sensitivity to endpoints.',''],
 ['Network accessibility','Routable transport network, destinations and origins','Set travel modes and costs. Route origins to destinations and summarise travel times.','Check network connectivity and compare with observed journeys.','network population'],
 ['Site suitability analysis','Decision criteria, constraints and stakeholder weights','Standardise criteria and apply exclusions before combining weighted scores.','Vary weights and inspect candidate sites independently.','land-cover network'],
 ['Species distribution modelling','Occurrence records, sampling effort and environmental predictors','Clean records, select background samples and fit a habitat suitability model.','Validate in separate spatial blocks and flag extrapolation.','vegetation land-cover biodiversity'],
 ['Regression analysis','Outcome, predictors and potential confounders','Define the estimand, select a model appropriate to the outcome and estimate uncertainty.','Inspect residuals, dependence and influential observations.',''],
 ['Survey research','Sampling frame and pilot questionnaire','Define the population, obtain consent, select a sample and document non-response.','Assess selection bias and account for the survey design.','social'],
 ['Qualitative interviews','Consent protocol, topic guide and de-identified transcripts','Recruit relevant perspectives, conduct interviews and code recurring and contradictory themes.','Review coding decisions and protect participant identities.','social'],
 ['Systematic review','Database queries, eligibility protocol and screening log','Search multiple sources, deduplicate, screen and extract comparable evidence.','Report exclusions, study quality and gaps in coverage.','literature'],
 ['Policy analysis','Official policy texts, implementation records and stakeholder evidence','Compare policy aims, instruments, resourcing and observed implementation.','Verify dates, jurisdiction and conflicting accounts.',''],
 ['Experimental design','Experimental units, treatments and outcome measurement protocol','Define controls and allocation, plan replication and record deviations.','Check attrition, baseline balance and uncertainty.',''],
 ['Spectral indices','Scaled surface reflectance for red, near-infrared (NIR) and shortwave infrared (SWIR1) bands','Mask invalid pixels, apply the product scale and offset and use sensor-specific bands. Compute NDVI = (NIR − red) / (NIR + red) and NDBI = (SWIR1 − NIR) / (SWIR1 + NIR). Exclude zero denominators.','Compare index distributions with labelled samples. Bare soil can resemble built-up land in NDBI.','optical'],
 ['Surface temperature analysis','Landsat Level-2 surface temperature, quality flags and observation times','Apply the published temperature scale and offset, convert kelvin to °C and compare matched seasons and overpass times across stable and converted areas.','Check cloud proximity, emissivity gaps and weather differences. Land surface temperature differs from air temperature.','thermal'],
 ['Agricultural production analysis','Crop calendars, harvested area, production records and farm management histories','Calculate yield as production divided by harvested area for each crop and season. Compare like units across farms or districts and record crop failures separately.','Cross-check a sample against field logs. Test sensitivity to missing harvests, irrigation and changes in reporting.','agriculture'],
 ['Population health analysis','De-identified health records, case definitions and matching population denominators','Define eligibility, geography and time at risk. Calculate the chosen rate per stated population unit and stratify by age or sex where counts permit.','Check changes in reporting completeness and catchment boundaries. Suppress small cells and obtain required ethics approvals before data access.','health'],
 ['Economic comparison','Indicator definitions, prices, deflators and comparable geographic units','Align fiscal periods and currencies. For monetary outcomes, convert nominal values to a common price year using the matching deflator. Compare levels and changes across groups.','Check revisions, inflation assumptions and structural breaks. State whether estimates are descriptive or supported by a causal design.','economics'],
 ['Climate variability','Station observations, quality flags and gridded climate records for the same variable','Choose a reference period. Aggregate rainfall by sum or temperature by mean over comparable seasons. Calculate departures from the baseline and plot annual anomalies.','Set a minimum completeness rule before analysis. Compare with independent stations and test sensitivity to missing years and serial dependence.','climate'],
 ['Participatory mapping','Consent agreements, base maps and local knowledge from diverse participant groups','Invite groups to map features separately, record disputed locations and agree on what may be published.','Return draft maps to participants for correction and remove sensitive locations before sharing.',''],
 ['Remote sensing','Sensor metadata, acquisition dates and independent reference observations','Choose spatial and temporal resolution from the feature size and observation frequency. Pilot the extraction on contrasting sites before processing the full extent.','Compare extracted features with independent observations and report omission and commission errors.','optical'],
 ['Watershed analysis','Elevation grid, outlet coordinates, drainage lines and observed flows','Check elevation units and sinks, derive flow direction and accumulation, snap outlets to mapped channels and delineate upstream basins.','Compare boundaries and channels with independent mapping. Vary the stream initiation threshold and outlet location.','rainfall network'],
 ['Shoreline change','Dated shorelines, tide records and imagery with known positional accuracy','Select a consistent shoreline proxy, account for tide stage and measure shore-normal displacement along fixed transects. Divide displacement by elapsed years for endpoint rates.','Propagate registration, tide and digitising uncertainty. Flag changes smaller than positional uncertainty.','optical'],
 ['Disaster resilience assessment','Hazard scenarios, service interruptions, recovery records and community priorities','Define a disruption scenario and critical services. Compare time to restore each service across communities and identify barriers to recovery.','Check event severity and gaps in records. Review results with affected groups before ranking priorities.','population'],
 ['Case studies','Case selection criteria, contextual records and accounts from multiple perspectives','Define case boundaries and select contrasting cases. Reconstruct a timeline for each before comparing common themes.','Look for competing explanations and describe limits on generalisation.','social']
];
// Recognise multiple concepts in a single description. Keep the original method text for handoff.
const rules=[
 ['Urban hydrology',/\b(urban hydrolog\w*|urban drainage|urban runoff|storm ?water|rainfall runoff|pluvial flood\w*|swmm)\b/],
 ['Flood hazard assessment',/\b(flood hazard|flood inundation|hydraulic modell?ing|hec ras)\b/],
 ['Flood risk assessment',/\bflood(?:ing)? risk\b|\brisk (?:of|from) (?:urban )?flood(?:s|ing)?\b/],
 ['Spectral indices',/\b(ndvi|ndbi|spectral ind(?:ex|ices))\b/],
 ['Land-cover classification',/\b(land (?:use|cover)|lulc|built up|urban (?:growth|expansion|sprawl)|deforestation|ndbi)\b/],
 ['Vegetation monitoring',/\b(vegetation|ndvi|crop monitoring|greenness)\b/],
 ['Change detection',/\b(change detection|multi temporal|land (?:use|cover) change|built up expansion|vegetation loss|urban (?:growth|expansion|sprawl)|deforestation)\b/],
 ['Surface temperature analysis',/\b(surface temperature|urban heat island[s]?|lst)\b/],
 ['Radar change detection',/\b(sar|radar|sentinel 1)\b/],
 ['Exposure analysis',/\b(flood(?:ing|s)?|inundation|hazard exposure)\b/],
 ['Agricultural production analysis',/\b(agriculture|agricultural production|crop yields?|maize yield|rice yield|wheat yield|crop productivity|harvests?|farm productivity|food production)\b/],
 ['Population health analysis',/\b(public health|disease|incidence|prevalence|mortality|morbidity|epidemiology|maternal health|malaria)\b/],
 ['Economic comparison',/\b(economics?|inflation|income[s]?|prices?|wages?|employment|unemployment|gdp|poverty|economic growth)\b/],
 ['Climate variability',/\b(climate|rainfall|precipitation|drought|air temperature)\b/],
 ['Network accessibility',/\b(travel times?|transport accessibility|network analysis)\b/],
 ['Survey research',/\b(surveys?|questionnaires?|household[s]?|social science[s]?|food security|education|energy access|gender and inclusion)\b/],
 ['Qualitative interviews',/\b(interviews?|focus groups?|thematic analysis|lived experiences?|perceptions?|qualitative|social science[s]?|gender and inclusion)\b/],
 ['Regression analysis',/\b(regression|econometric[s]?)\b/],
 ['Time-series analysis',/\btime series\b/],
 ['Systematic review',/\b(systematic review|literature review|evidence synthesis)\b/],
 ['Watershed analysis',/\b(watershed management|drainage basin|catchment delineation)\b/],
 ['Shoreline change',/\b(coastal erosion|shoreline change)\b/],
 ['Disaster resilience assessment',/\bdisaster resilience\b/],
 ['Species distribution modelling',/\bhabitat suitability\b/],
 ['Policy analysis',/\b(policy analysis|social policy|policy evaluation)\b/]
];
const key=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const byName=new Map(presets.map(m=>[m[0],m]));
function recognise(text,explicit=false){
 const value=key(text);
 const exact=presets.find(m=>key(m[0])===value);
 if(exact && explicit)return [exact[0]];
 const matches=new Set(rules.filter(([,pattern])=>pattern.test(value)).map(([name])=>name));
 for(const [name] of presets)if((' '+value+' ').includes(' '+key(name)+' '))matches.add(name);
 return [...matches];
}
function design(input){
 const area=input.focus?.trim()||'';
 const id=Object.keys(areas).find(k=>k===area||key(areas[k])===key(area));
 if(!area||!['question','area','period','deliverable'].every(k=>input[k]?.trim()))throw Error('Complete the research area, question, scope, period and output.');
 const names=[...new Map([input.primary,input.secondary,...(input.additional||'').split(/\r?\n/)].filter(n=>n?.trim()).map(n=>[key(n)||n.trim(),n.trim()])).values()];
 const selected=new Set(),unknown=[];
 for(const name of names){
  const hits=recognise(name,true);
  if(!hits.length)unknown.push(name);
  hits.forEach(h=>selected.add(h));
 }
 const context=area+' '+input.question;
 // Evidence reviews and proposals describe other studies. Avoid prescribing fieldwork by default.
 if(!['literature','proposal'].includes(id)){
  const review=selected.has('Systematic review')||/\b(systematic review|literature review|evidence synthesis)\b/.test(key(context));
  if(review)selected.add('Systematic review');
  else recognise(context).forEach(h=>selected.add(h));
 }
 if(selected.has('Radar change detection')&&!selected.has('Land-cover classification')&&!selected.has('Spectral indices')){
  selected.delete('Remote sensing');
 }
 // Hazard, exposure and vulnerability are separate requirements. A risk study can reuse existing hazard maps.
 const risk=selected.has('Flood risk assessment'),urban=selected.has('Urban hydrology');
 if(risk){
  selected.add('Flood hazard assessment');
  selected.add('Exposure analysis');
 }
 const base=id?core.makePlan({...input,focus:id}):null;
 const summary=base?.summary||['Objective: '+input.question,'Scope: '+input.area,'Period: '+input.period,'Output: '+input.deliverable].join('\n');
 const years=(input.period.match(/\b(?:18|19|20)\d{2}\b/g)||[]).map(Number);
 const start=years[0],end=years[years.length-1];
 if(years.length===2 && start>end)throw Error('Enter the earlier year first.');
 const sources=[...(base?.sources||[])].filter(text=>!(end<2015&&text.includes('Sentinel-2')||end<2014&&text.includes('Sentinel-1'))),steps=[],checks=[...(base?.checks||[])],notes=[],outputs=[];
 const tags=new Set(id==='buildings'?['network']:['vegetation','land-cover','flood'].includes(id)?[id]:[]);
 const land=selected.has('Land-cover classification'),change=selected.has('Change detection');
 const optical=land||selected.has('Shoreline change')||selected.has('Remote sensing')||selected.has('Spectral indices')||selected.has('Vegetation monitoring')||selected.has('Surface temperature analysis');
 if(id==='literature'||(!selected.size&&!base))tags.add('literature');
 if(selected.has('Climate variability')&&/\b(rainfall|precipitation|drought)\b/i.test(context))tags.add('rainfall');
 if(urban||risk){
  steps.push('Identify the flood sources affecting '+input.area+' and define the reporting units, storm durations and scenarios. Distinguish local rainfall and drainage overload from river flooding and possible backwater effects.');
  notes.push('Confirm whether the study covers surface runoff, river flooding or both. Check the availability of local storm and drainage records before choosing a model.');
 }
 if(urban){
  sources.push('Local intensity–duration–frequency curves and storm time series at a time step short enough to resolve the catchment response. Daily rainfall grids alone cannot resolve short urban storms.');
  outputs.push('Subcatchment and drainage maps, storm inputs, outlet hydrographs and a calibration and independent validation report.');
 }
 if(selected.has('Flood hazard assessment'))outputs.push('Flood depth and extent maps for each scenario with uncertainty, units and probability assumptions.');
 if(risk){
  notes.push('Exposure alone cannot establish risk. Without credible event probabilities, keep scenario consequences separate and omit annualised losses.');
  outputs.push('A flood risk register by zone linking likelihood, exposed people and assets, vulnerability, consequences and mitigation priorities.');
 }
 if(selected.size)notes.push('Suggested methods · '+[...selected].join(' · ')+'. Keep the ones that fit your question.');
 if(unknown.length)notes.push('Needs a protocol · '+unknown.join(', ')+'. Confirm the inputs, procedure and acceptance criteria with a specialist.');
 if(!selected.size&&!base)notes.push('General plan only. Add a specific method or describe what you will measure to get more targeted guidance.');
 if(selected.has('Surface temperature analysis')&&selected.has('Exposure analysis')){
  notes.push('Choose a temperature or flood exposure analysis, or report both separately. Flood risk also requires hazard likelihood and vulnerability evidence.');
 }
 if(['Survey research','Qualitative interviews','Population health analysis','Participatory mapping','Case studies'].some(m=>selected.has(m))){
  steps.push('Before recruitment or record access, agree on ethics review, consent or lawful access, data minimisation and secure storage. Keep identifiers separate from analysis files.');
 }
 if(selected.has('Exposure analysis')&&start<2014)notes.push('For years before Sentinel-1, look for dated flood archives or comparable modelled hazard maps. Do not extrapolate recent event footprints backwards.');
 if(optical){
  tags.add('optical');
  steps.push('Fix the boundary for '+input.area+' across all dates. Define any subzones or corridors explicitly. Choose one projected grid suited to area measurement and document its resolution.');
  if(years.length===2&&end-start>=10){
   const interval=end-start>50?10:5,dates=[];
   for(let y=start;y<end;y+=interval)dates.push(y);
   dates.push(end);
   steps.push('Candidate comparison years · '+dates.join(', ')+'. Check same-season coverage first and record any substitutions. Use more frequent observations for annual trends.');
  }
  if(start && start<1982)notes.push('Earlier years need historical maps or other archives. Landsat Collection 2 Level-2 products cannot cover this entire period.');
  if(start && start>=1982 && start<2015 && end>=2015)notes.push('Sentinel-2 can supplement recent years only. Use a consistent Landsat grid for comparisons across the full period where available.');
  if(end<1982)sources.push('Seek dated aerial photographs and historical maps. Assess georeferencing error and confirm whether spectral bands exist before computing indices.');
  else sources.push('Check USGS Landsat Collection 2 Level-2 availability by date and location. Record scene IDs, acquisition dates, cloud masks and valid area.');
  steps.push('Build seasonal composites after masking cloud, shadow and invalid pixels. Align grids and check for shifts across sensors before comparing dates.');
 }
 if(base&&!(['land-cover','vegetation'].includes(id)&&optical))steps.push(...base.steps);
 if(land){
  sources.push('Independent, date-matched reference labels for built-up land, vegetation, bare ground, water and any locally important classes.');
  outputs.push('Class maps for each date, mapped hectares and an accuracy table with class-specific errors and uncertainty.');
 }
 if(land&&change)outputs.push('A transition matrix in hectares per interval showing gains, losses and unchanged areas for each class.');
 if(selected.has('Exposure analysis'))outputs.push('Exposure counts by zone and event date, with coverage gaps and the source of each hazard footprint.');
 if(selected.has('Surface temperature analysis'))outputs.push('Temperature differences in °C for comparable groups, with observation dates and valid pixel counts.');
 // Apply processing dependencies even when the user lists methods in another order.
 const order=['Remote sensing','Spectral indices','Vegetation monitoring','Land-cover classification','Change detection','Radar change detection','Surface temperature analysis','Watershed analysis','Urban hydrology','Flood hazard assessment','Exposure analysis','Flood risk assessment'];
 const ordered=[...new Set([...order.filter(n=>selected.has(n)),...selected])];
 for(const name of ordered){
  const [,source,step,check,topic]=byName.get(name);
  sources.push(source);
  steps.push(name+' — '+step);
  checks.push(check);
  topic.split(' ').filter(Boolean).forEach(tag=>tags.add(tag));
 }
 if(urban&&land)steps.push('Estimate connected impervious area from the mapped classes and field checks. Rerun the same storm and drainage conditions for each land-cover scenario to isolate the effect of development.');
 if(land&&change&&selected.has('Surface temperature analysis')){
  steps.push('Compare temperature changes on land converted to built-up use with changes on nearby stable vegetation and stable built-up sites. Match baseline conditions and report the difference in changes with uncertainty.');
 }
 if(land&&change&&selected.has('Exposure analysis')){
  steps.push('Overlay each year’s built-up footprint on one fixed flood hazard scenario to isolate changes in exposed area. To assess changing hazard, repeat with comparable dated scenarios and document differences in event severity.');
 }
 if(land){
  checks.push('Use a separate stratified reference sample for each date. Report confusion matrices, producer’s and user’s accuracy and area estimates adjusted for the sampling design, with confidence intervals.');
  if(change)steps.push('Compare consecutive maps on common valid pixels. Cross-tabulate class transitions, multiply pixel counts by pixel area and convert square metres to hectares by dividing by 10,000.');
 }
 if(selected.has('Agricultural production analysis')&&selected.has('Climate variability')){
  steps.push('Match seasonal weather to crop calendars and harvest locations. Compare yield anomalies across dry and wet seasons, accounting for irrigation, inputs and changes in cultivated area.');
 }
 if(selected.has('Survey research'))outputs.push('A sampling plan, response rates by stratum and weighted estimates with confidence intervals where the design permits.');
 if(selected.has('Qualitative interviews'))outputs.push('A codebook and anonymised evidence table showing common themes, divergent accounts and supporting excerpts.');
 if(selected.has('Population health analysis'))outputs.push('A table of rates with denominators, confidence intervals and suppression rules.');
 if(selected.has('Economic comparison'))outputs.push('A comparable indicator series with units, base year and sensitivity to alternative assumptions.');
 if(selected.has('Agricultural production analysis'))outputs.push('Yield estimates by crop and season with the harvested area, production units and missing observations reported.');
 if(selected.has('Climate variability'))outputs.push('An anomaly chart with the reference period, missing observations and uncertainty marked.');
 if(!base&&!ordered.length){
  sources.push('Primary records covering '+input.area+' in '+input.period+', a data dictionary and independent evidence for comparison.');
  steps.push('Define the units of observation, inclusion rules and measurable outcomes. Pilot the procedure on a small sample before full collection.','Record exclusions and missing values, summarise results by group and compare against an independent source.');
  checks.push('Test whether changing the inclusion rules alters the conclusions. Report missing evidence and limits to generalisation.');
 }
 if(selected.has('Qualitative interviews')&&selected.has('Survey research'))steps.push('Create a joint table with one row per research question. Compare survey estimates with interview themes and explain where accounts differ without identifying respondents.');
 else if(ordered.length>1)steps.push('Bring results together using comparable units, locations and dates. Document conflicting findings, alternative explanations and any gaps. Associations alone cannot establish cause.');
 if(/policy|recommendation/i.test(input.deliverable))outputs.push('A decision table linking each recommendation to a finding, its uncertainty and a responsible organisation.');
 outputs.push('Prepare '+input.deliverable+' for '+input.area+' ('+input.period+'). Include a source register, reproducible steps, limitations and unresolved questions.');
 const datasets=catalogue.filter(([,title,url,topics])=>{
  if(!topics.split(' ').some(tag=>tags.has(tag)))return false;
  if(/NIHSA/.test(title)&&!/\bnigeria\b/i.test(input.area))return false;
  if(/WorldCover/.test(title)&&start&&(end<2020||start>2021))return false;
  if(/JRC Global Surface Water/.test(title)&&end<1984)return false;
  if(/Sentinel-1/.test(title)&&end<2014)return false;
  if(/Landsat|USGS/.test(title)&&end<1982)return false;
  if(/ERA5/.test(title)&&end<1940)return false;
  if(/CHIRPS/.test(title)&&end<1981)return false;
  return true;
 }).map(([,title,url])=>({title,url}));
 return {matched:ordered,title:base?.title||area+' — research brief',summary:summary+(names.length?'\nRequested methods: '+names.join(' + '):''),sources:[...new Set(sources)],steps,checks:[...new Set(checks)],methods:names,tags:[...tags],notes,outputs,datasets};
}
function attach(doc){
 for(const [id,items] of [['areas',suggestions],['approaches',presets.map(m=>m[0])]]){
  const list=doc.getElementById(id);
  if(list)for(const value of items){
   const option=doc.createElement("option");option.value=value;list.append(option);
  }
 }
}
const api={areas,presets,design,attach};
if(typeof module==='object')module.exports=api;else root.GKMethods=api;
})(globalThis);
