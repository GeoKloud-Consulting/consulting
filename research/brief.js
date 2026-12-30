(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.GKResearch;
// Objective, question, calculation, inference conditions and suitable software.
const guides={
 'Urban hydrology':['Estimate storm runoff and drainage capacity by subcatchment','Where do drains surcharge, and how do peak flows change under alternative storms?',
 'Runoff coefficient = event direct runoff volume (m³) / [catchment rainfall depth (m) × contributing area (m²)]. Compare like storms and separate baseflow.',
 'Check observed and simulated event volumes, peak flow bias and timing errors on withheld storms. Test infiltration and blockage assumptions.','QGIS for catchments and EPA SWMM for urban runoff and drainage routing'],
 'Flood hazard assessment':['Map inundation depth and extent for specified scenarios','Which locations experience the greatest depth or velocity?',
 'Where the surface is hydraulically connected, depth = max(0, water surface elevation − ground elevation). Use the same vertical datum.',
 'Report depth error at surveyed points and overlap of observed and simulated footprints. A rainfall return period does not automatically give the flood return period.','Use surveyed hazard maps or a suitable hydraulic model such as HEC-RAS 2D for overland flow'],
 'Flood risk assessment':['Estimate scenario consequences and identify priority areas','How do likelihood, exposure, vulnerability and coping capacity affect priorities?',
 'For direct asset damage, scenario loss = sum of exposed asset values × their respective damage fractions. With a defensible full loss curve, expected annual damage is the area under loss versus annual exceedance probability.',
 'Compare modelled consequences with independent damage reports. Test uncertainty in damage curves, event frequencies and asset values. Report non-monetary impacts separately.','QGIS for risk mapping and R for scenario loss and uncertainty analysis'],
 'Network accessibility':['Estimate travel times from origins to services','Which communities fall outside the chosen travel-time threshold?',
 'Path time = sum of edge lengths divided by their respective speeds, plus transfer delays.',
 'Report median and upper-percentile journey times. Compare route estimates with observed trips by transport mode.','QGIS network analysis or Python with NetworkX'],
 'Spatial interpolation':['Measure prediction error at withheld sites','Which method performs best in sparsely sampled areas?',
 'RMSE = square root of the mean squared prediction error. Report bias as mean predicted minus observed value.',
 'Compare methods on identical spatial folds. Fit interpolation parameters only on training sites.','R with gstat for variograms and cross-validation'],
 'Time-series analysis':['Estimate change over time after accounting for seasonality','Do trends persist across alternative time windows?',
 'Period change = current value − previous value. Compare like seasons for seasonal data.',
 'Check residual autocorrelation, breaks in measurement and missing intervals. Reserve later periods for forecast evaluation.','R for trend and residual diagnostics'],
 'Site suitability analysis':['Rank eligible locations against agreed criteria','Which sites remain suitable under alternative weights?',
 'Weighted score = sum of standardised scores multiplied by their weights. Apply exclusions separately.',
 'Vary criteria weights and compare rank stability before field verification.','QGIS for masks and weighted overlay'],
 'Species distribution modelling':['Estimate environmental suitability across the study area','Where are predictions most sensitive to sampling effort?',
 'Calculate omission as the fraction of withheld occurrences below the chosen threshold.',
 'Use spatial holdouts and compare omission rates against a baseline. Evaluate extrapolation beyond sampled conditions.','R with terra and a validated distribution model'],
 'Policy analysis':['Assess implementation against the stated policy commitments','Which obligations have evidence of implementation?',
 'Create a matrix of obligations, indicators, evidence dates and implementation status.',
 'Compare administrative and stakeholder accounts. Treat missing evidence as unresolved.','A versioned policy evidence register'],
 'Experimental design':['Estimate the contrast between treatment and comparison groups','What is the magnitude and uncertainty of the pre-specified effect?',
 'For continuous outcomes the unadjusted difference is the treatment mean minus the comparison mean.',
 'Pre-specify a primary outcome and power assumptions. Match uncertainty estimates to the unit of allocation and examine attrition.','R for power calculations and analysis'],
 'Participatory mapping':['Document spatial priorities across participant groups','Where do groups agree and where are locations disputed?',
 'Record agreement and dissent by feature and group, with location uncertainty.',
 'Triangulate interpretations with participants. Avoid treating attendance as a representative sample.','QGIS with restricted access to sensitive features'],
 'Watershed analysis':['Delineate drainage areas for selected outlets','How sensitive are basin boundaries to the outlet and elevation grid?',
 'Drainage density = total stream length in kilometres / catchment area in square kilometres.',
 'Compare delineated boundaries with reference catchments under several stream thresholds.','GRASS GIS hydrology tools in QGIS'],
 'Shoreline change':['Measure shoreline displacement on fixed transects','Where does displacement exceed mapping uncertainty?',
 'Endpoint rate = signed displacement in metres / elapsed years.',
 'Propagate positional errors and compare rates across transects with spatial dependence in mind.','QGIS for transects and shoreline intersections'],
 'Disaster resilience assessment':['Compare service recovery intervals across communities','Which services remained disrupted longest?',
 'Recovery interval = verified restoration time − interruption time.',
 'Flag ongoing outages as censored. Compare recovery curves within similar hazard severity groups.','R for time-to-event analysis'],
 'Case studies':['Compare the sequence of events across selected cases','Which explanations hold across contrasting cases?',
 'Align cases in an evidence matrix by event, actor, outcome and source.',
 'Check alternative explanations against negative cases and document where evidence is incomplete.','A coded case register and source timeline'],
 'Radar change detection':['Estimate the extent of candidate radar change','Which changes persist under alternative thresholds?',
 'For positive linear backscatter, change in dB = 10 × log₁₀(after / before). For dB inputs use subtraction.',
 'Compare mapped changes with independent event observations and report false detections by terrain type.','ESA SNAP for radar preprocessing'],
 'Spectral indices':['Measure spectral differences across comparable observations','Where are index changes consistent with independent evidence?',
 'NDVI = (NIR − red) / (NIR + red). NDBI = (SWIR1 − NIR) / (SWIR1 + NIR).',
 'Inspect index distributions by reference class. Evaluate thresholds on held-out sites.','QGIS raster calculator for scaled reflectance'],
 'Remote sensing':['Assess usable coverage across observation periods','Which places and dates have reliable imagery?',
 'Coverage (%) = 100 × valid area / target area.',
 'Compare the distribution of missing pixels across sites and seasons before comparing outcomes.','Earth Engine or QGIS for quality masking'],
 'Land-cover classification':['Estimate the area of each land-cover class at each date','Where did built-up land replace vegetation, and how much area changed?',
 'Mapped hectares = valid class pixels × projected pixel area (m²) / 10,000. NDBI = (SWIR1 − NIR) / (SWIR1 + NIR).',
 'Estimate class areas from the stratified reference sample with design weights and 95% confidence intervals. Report map counts separately.','QGIS for grid alignment and area tables, Earth Engine for classification'],
 'Change detection':['Quantify gains, losses and persistence between consecutive dates','Which transitions account for the largest changes?',
 'Net change = final area − initial area. Percentage change = 100 × net change / initial area, undefined at zero baseline.',
 'Sample both changed and unchanged areas. Estimate transition uncertainty from independent paired labels at both dates.','QGIS raster calculator and cross-tabulation'],
 'Vegetation monitoring':['Compare vegetation greenness by season and zone','Which zones show sustained declines in greenness?',
 'NDVI = (NIR − red) / (NIR + red). Use scaled reflectance and exclude zero denominators.',
 'Compare paired seasonal medians on common valid sites. Use a spatial block bootstrap if sites are clustered.','Earth Engine for masked composites and QGIS for zonal summaries'],
 'Surface temperature analysis':['Estimate surface warming by land-cover transition','How do converted sites compare with nearby stable sites?',
 'For raw USGS Landsat Collection 2 Level-2 ST pixels only, °C = DN × 0.00341802 + 149 − 273.15. Exclude fill pixels and avoid double scaling.',
 'Compare matched changes with spatially clustered intervals. Check pre-existing differences and weather before interpreting associations.','QGIS raster calculator and R for matched comparisons'],
 'Exposure analysis':['Measure exposed population or assets within each hazard scenario','Which zones show the greatest exposure under the same hazard assumptions?',
 'Exposure share (%) = 100 × exposed units / total eligible units. Keep population, buildings and area separate.',
 'Recalculate exposure across plausible hazard thresholds. Report a sensitivity range separately from sampling uncertainty.','QGIS intersection and zonal statistics'],
 'Agricultural production analysis':['Estimate seasonal yields for each crop','Which crops or seasons have the largest yield differences?',
 'Yield (t/ha) = production (t) / harvested area (ha). Flag zero area separately.',
 'For repeated farm observations use a mixed model with farm effects. Inspect residuals and record irrigation and input differences.','R for repeated farm measurements'],
 'Population health analysis':['Compare the specified health outcome across eligible groups','How do rates differ across comparable populations?',
 'Incidence rate = new cases / person-time at risk. For point prevalence divide current cases by the eligible population at that time.',
 'Use Poisson regression with a log person-time offset for incident counts. Check overdispersion and age structure. For prevalence account for sample design.','R for standardisation and rate intervals'],
 'Climate variability':['Estimate departures from a common climate baseline','Which seasons have the largest anomalies?',
 'Anomaly = observed seasonal value − baseline mean for the same season.',
 'With a sufficiently long series estimate Sen’s slope and check serial dependence before using a trend test. Report robustness to the baseline.','R for seasonal aggregation and trend analysis'],
 'Economic comparison':['Measure comparable economic differences across groups and years','How sensitive are the observed differences to price adjustments?',
 'Real value = nominal value × base-period price index / current price index for monetary measures.',
 'Compare changes in real values. For panel data consider unit and period effects with clustered uncertainty and check time-varying confounders.','R or Stata for panel comparisons'],
 'Survey research':['Estimate the distribution of responses in the target population','Which groups report different outcomes?',
 'Weighted proportion = sum of weights for qualifying responses / sum of weights for valid responses.',
 'Account for clustering, strata and weights in intervals. Compare respondents and non-respondents on known characteristics.','R survey package for design-based estimates'],
 'Qualitative interviews':['Describe recurring themes and divergent experiences','How do accounts differ across participant groups?',
 'Build a participant-by-theme matrix. Record the code definition, supporting excerpt and exceptions.',
 'Compare independent coding of a subset and reconcile disagreements. Avoid inferring population prevalence from purposive interviews.','Taguette or a protected coding spreadsheet'],
 'Systematic review':['Assess the strength and consistency of eligible studies','Where do studies agree and where does uncertainty remain?',
 'Track records screened, duplicates, exclusions with reasons and included studies.',
 'Compare risk of bias and population differences before pooling. Use narrative synthesis when measures are incompatible.','Zotero for deduplication and a screening register'],
 'Regression analysis':['Estimate the adjusted association between predictors and outcome','How does the association change after adjustment?',
 'For continuous outcomes with a linear conditional mean, E(Y | X) = β₀ + Σ βⱼXⱼ.',
 'Check functional form, influential observations and dependence. Report confidence intervals and hold out data for predictive evaluation.','R for estimation and diagnostics']
};
const periodRows=[
 ['Landsat 4 TM',1982,1993],['Landsat 5 TM',1984,2012],['Landsat 7 ETM+',1999,2024],
 ['Landsat 8 OLI/TIRS',2013,Infinity],['Landsat 9 OLI-2/TIRS-2',2021,Infinity]
];
const metadata=[
 [/temperature product/,'Product guide','Sensor dependent','Scale thermal pixels and check quality flags'],
 [/CHIRPS/,'1981 onward','0.05°','Seasonal rainfall context, not a flood footprint'],
 [/WorldCover/,'2020 and 2021','10 m','Recent class comparison. Check definitions before use'],
 [/JRC Global/,'From 1984, release dependent','30 m','Screen persistent water and inspect occurrence history'],
 [/Sentinel-1/,'From 2014','Mode dependent','Compare matched radar observations around an event'],
 [/WorldPop/,'Product dependent','Grid dependent','Population exposure. Check year and count versus density'],
 [/NIHSA/,'Request station dates','Gauge','Check event timing and data permissions'],
 [/ERA5/,'From 1940','0.25° atmosphere','Weather context. Check variable, units and aggregation'],
 [/FAOSTAT/,'Varies by crop','National','Compare production totals with local records'],
 [/WHO/,'Indicator dependent','Population group','Check case definitions and denominator compatibility'],
 [/Development Indicators/,'Indicator dependent','Economy','Harmonise units, price bases and revisions'],
 [/Microdata/,'Survey rounds','Sample units','Inspect weights, consent and access restrictions'],
 [/GBIF/,'Record dates','Occurrence','Inspect positional error and sampling bias'],
 [/OpenStreetMap/,'Extract date','Network edges','Validate road connectivity and completeness']
];
function resources(plan,first,last){
 const rows=[];
 for(const d of plan.datasets){
  if(d.title.includes('EarthExplorer')){
   for(const [title,start,end] of periodRows){
    if(last<start||first>end)continue;
    const a=Math.max(first||start,start),b=Math.min(last||Infinity,end);
    rows.push({...d,title,years:b===Infinity?'From '+a:a===b?String(a):a+'–'+b,scale:'30 m optical',
     use:'Check seasonal coverage for reflectance and available temperature products.'+(start===1999?' Screen scan-line gaps after May 2003.':'')});
   }
   continue;
  }
  const [,years,scale,use]=metadata.find(([re])=>re.test(d.title))||[null,'Check release','Check metadata','Review source records and coverage'];
  rows.push({...d,years,scale,use});
 }
 if(plan.tags.includes('optical')&&(!last||last>=2015))rows.push({title:'Sentinel-2 MSI',years:'From 2015',scale:'10–60 m',use:'Recent detail only. Check band resolution and product dates.',url:'https://browser.dataspace.copernicus.eu/'});
 return rows;
}
function build(input,plan){
 const years=input.period.match(/\b(?:18|19|20)\d{2}\b/g)?.map(Number)||[];
 const first=years[0],last=years[years.length-1];
 const names=plan.matched||[],selected=names.map(n=>guides[n]).filter(Boolean);
 if(!selected.length)selected.push(['Document evidence for '+input.question,'Which observations support the objective and what remains unresolved?',
 'Define each outcome, its unit, inclusion rules and the evidence needed to interpret it.',
 'Inspect missingness and selection bias. Choose an estimator only after confirming the sampling design and outcome type.','Use a versioned data register and a reproducible analysis log']);
 if(names.includes('Spectral indices')&&names.includes('Vegetation monitoring')&&names.includes('Land-cover classification')){
  selected.splice(selected.indexOf(guides['Spectral indices']),1);
 }
 const objectives=selected.map(([o,q])=>o+' — '+q);
 if(names.includes('Land-cover classification')&&!/built[ -]up|urban|ndbi/i.test(input.question+' '+input.focus+' '+input.primary)){
  const index=selected.indexOf(guides['Land-cover classification']);
  objectives[index]='Estimate the area of each land-cover class — How much of the study area does each class occupy at each date?';
  selected[index]=[...selected[index]];
  selected[index][2]='Mapped hectares = valid class pixels × projected pixel area (m²) / 10,000.';
 }
 const formulas=selected.map(g=>g[2]),stats=selected.map(g=>g[3]),software=[...new Set(selected.map(g=>g[4]))];
 const data=resources(plan,first,last);
 if(formulas.some(f=>/NDVI|NDBI/.test(f))){
  formulas.push('NIR is near-infrared reflectance and SWIR1 is shortwave infrared reflectance. Use the correct bands for each sensor, mask invalid values and exclude zero denominators.');
 }
 const limitations=['Treat this as a proposed research design. Confirm sources, dates, sampling requirements and analysis choices with the research team.', 'Check permissions, licences and the representativeness of each source. Record missing years, exclusions and changes in definitions.',
 'Agree on consent, access controls and retention before collecting personal information. Aggregate sensitive locations and suppress identifiable results.'];
 if(plan.tags.includes('optical'))limitations.push('Different sensors, cloud cover and mixed pixels can create apparent change. Report valid coverage by date and preserve the coarsest effective resolution.');
 let flow=['Define scope and outcomes','Acquire and check evidence',...(names.length?names:['Apply the proposed workflow']),'Validate and quantify limitations','Interpret and report findings'];
 const procedures=[];
 const urban=names.includes('Urban hydrology'),risk=names.includes('Flood risk assessment');
 let diagram;
 if(urban||risk){
  const hazard=[],impacts=[],finish=[];
  if(urban){
   hazard.push('Delineate catchments and drains','Select rainfall and storm scenarios');
   if(names.includes('Land-cover classification'))hazard.push(names.includes('Change detection')?'Compare impervious cover over time':'Estimate connected impervious area');
   hazard.push('Model runoff and route drainage','Test flows against separate storms');
   procedures.push('Use measured pipe and channel geometry and a common elevation datum. Check the network for disconnected links. Represent runoff entering each inlet and downstream controls. A surcharged node alone does not define the flooded area.');
  }else{
   hazard.push('Select documented flood scenarios','Check likelihood and map resolution');
   if(names.includes('Land-cover classification'))hazard.push(names.includes('Change detection')?'Map land-cover change':'Map relevant land-cover classes');
  }
  if(names.includes('Radar change detection'))hazard.push('Compare matched radar scenes');
  if(names.includes('Flood hazard assessment')){
   hazard.push('Map flood depth and extent','Validate against observed flooding');
  }
  if(names.includes('Exposure analysis')){
   impacts.push('Locate people and assets','Check dates and remove duplicates');
   if(risk)impacts.push('Assess vulnerability and capacity','Check local impact records');
   finish.push('Overlay hazard zones with people and assets');
  }
  if(risk){
   finish.push('Estimate consequences by scenario','Assess risk using likelihood and vulnerability','Test uncertainty and rank mitigation priorities');
   procedures.push('If modelling is infeasible, use documented hazard layers with compatible dates and probability definitions. If these are also unavailable, limit the study to screening and document the missing inputs.');
  }else finish.push('Compare drainage scenarios and uncertainty');
  if(names.includes('Surface temperature analysis'))finish.push('Report temperature changes separately');
  const title=urban?(risk?'Urban hydrology and flood risk':'Urban hydrology'):'Flood risk assessment';
  diagram={title,scope:input.area+' · '+input.period,hazard,impacts,finish};
  flow=[title+' · '+diagram.scope,'Define flood sources and scenarios',...hazard.map(t=>'Hydrology and hazard · '+t),...impacts.map(t=>'Exposure and vulnerability · '+t),...finish];
 }

 if(names.includes('Land-cover classification')){
  procedures.push('Write a class key with examples for ambiguous boundaries. Split reference sites into training and independent validation sets before tuning. Keep all pixels from one site in one partition.');
  procedures.push('Use the same feature definitions across dates. For Landsat 5/7 use red, NIR and SWIR1 bands 3, 4 and 5. For Landsat 8/9 use 4, 5 and 6. Inspect overlap years for sensor differences.');
 }
 if(names.includes('Change detection'))procedures.push('Set rows to the earlier classes and columns to the later classes. The diagonal records persistence. Sum off-diagonal entries by row for gross losses and by column for gains.');
 if(names.includes('Survey research'))procedures.push('List strata and sampling units, select the precision required for the main estimate and allow for clustering and expected non-response. Pilot the questionnaire and document the final response rate by stratum.');
 if(names.includes('Qualitative interviews'))procedures.push('Pilot the topic guide with contrasting participants. Maintain an audit trail of coding revisions and report divergent accounts alongside recurring themes.');
 const available=[];
 if((!last||last>=2015)&&names.includes('Land-cover classification'))available.push('land-cover');
 if(!last||last>=2018){
  if(names.includes('Exposure analysis'))available.push('flood');
  if(names.includes('Vegetation monitoring')||names.includes('Spectral indices'))available.push('NDVI');
  if(names.includes('Land-cover classification')||names.includes('Spectral indices'))available.push('NDBI');
 }
 if((urban||/rainfall|precipitation|drought/i.test(input.question+' '+input.focus))&&(!last||last>=1981))available.push('rainfall');
 return {diagram,procedures,objectives,formulas,stats,software,data,limitations,flow,available,first,last,refs:[],query:(input.focus+' '+input.area).slice(0,200)};
}
async function search(query,signal,request=fetch){
 const url=new URL('https://api.crossref.org/works');
 url.searchParams.set('query.bibliographic',query.trim().slice(0,200));url.searchParams.set('rows','12');
 const response=await request(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('Search unavailable');
 const refs=[];
 for(const item of (await response.json()).message.items){
  let doi;try{doi=core.normalizeDoi(item?.DOI);}catch{continue;}
  const title=item.title?.[0];
  if(typeof title!=='string'||!title.trim()||refs.some(r=>r.doi===doi))continue;
  const author=item.author?.[0],year=item.published?.['date-parts']?.[0]?.[0];
  const citation=[author?.family||author?.name,Number.isInteger(year)?year:null,title].filter(Boolean).join(' · ').replace(/\s+/g,' ').slice(0,500);
  refs.push({doi,citation,url:'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/')});
  if(refs.length===6)break;
 }
 return refs;
}
const headings=['Research overview','Objectives and research questions','Data requirements and acquisition','Research methodology','Mathematical framework','Statistical analysis and interpretation','Methodology flowchart','Validation and quality assurance','Expected deliverables','Relevant literature','Limitations and ethics'];
function sections(p,b){
 const items=[[p.summary,...p.notes],b.objectives,[...b.data.map(d=>[d.title,d.years,d.scale,d.use,d.url].join(' · ')),...p.sources],
 [...p.steps.map((s,i)=>(i+1)+'. '+s),...b.procedures,...b.software],b.formulas,b.stats,b.flow,p.checks,p.outputs,
 b.refs.length?['Crossref candidates for review · '+b.searched,...b.refs.map(r=>r.citation+' '+r.url)]:['Suggested literature search · '+b.query],b.limitations];
 return headings.map((h,i)=>[String(i+1).padStart(2,'0')+'   '+h,items[i]]);
}
const api={build,search,sections,headings};
if(typeof module==='object')module.exports=api;else root.GKBrief=api;
})(globalThis);
