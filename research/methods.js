(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.GKResearch;
const areas={
 'land-cover':'Land-cover change',flood:'Flood extent and exposure',buildings:'Building and infrastructure mapping',
 vegetation:'Vegetation and agricultural monitoring',literature:'Literature and evidence review',proposal:'Proposal and policy research'
};
const suggestions=[...Object.values(areas),'Rainfall variability','Drought and climate adaptation','Urban heat islands','Watershed management','Habitat suitability','Coastal erosion','Transport accessibility','Public health','Education','Food security','Energy access','Environmental economics','Social policy','Disaster resilience','Gender and inclusion'];
// Each approach supplies its own evidence, procedure, validity check and dataset tags.
const presets=[
 ['Radar change detection','Matched Sentinel-1 scenes and permanent water masks','Align pre-event and event scenes by orbit and polarisation. Compare backscatter and exclude radar shadow and persistent water.','Test thresholds against independent event observations.','flood'],
 ['Exposure analysis','Dated hazard footprints and geocoded population or asset data','Harmonise dates and geometry. Intersect footprints with assets and summarise exposed counts by zone.','Check duplicates and boundary effects. Keep exposure separate from confirmed losses.','flood population'],
 ['Vegetation monitoring','Seasonal reflectance composites and field plots','Mask clouds and compare vegetation indices for matched seasons.','Check sensitivity to rainfall, phenology and mixed pixels.','vegetation'],
 ['Land-cover classification','Harmonised imagery and labelled samples','Define a class scheme and train a classifier on spatially separated samples.','Use independent test data and report class-specific errors.','land-cover'],
 ['Change detection','Two comparable maps or calibrated image series','Align dates, grids and class definitions. Summarise transitions and stable areas.','Quantify errors from both input maps.','land-cover'],
 ['Spatial interpolation','Geocoded observations with consistent units','Compare IDW and kriging on common prediction locations.','Use spatially blocked validation and report bias and RMSE.','rainfall'],
 ['Time-series analysis','Repeated, dated measurements and metadata on breaks','Inspect gaps, seasonality and changes in measurement methods. Estimate trends over comparable periods.','Check autocorrelation and sensitivity to endpoints.','rainfall vegetation'],
 ['Network accessibility','Routable transport network, destinations and origins','Set travel modes and costs. Route origins to destinations and summarise travel times.','Check network connectivity and compare with observed journeys.','network population'],
 ['Site suitability analysis','Decision criteria, constraints and stakeholder weights','Standardise criteria and apply exclusions before combining weighted scores.','Vary weights and inspect candidate sites independently.','land-cover network'],
 ['Species distribution modelling','Occurrence records, sampling effort and environmental predictors','Clean records, select background samples and fit a habitat suitability model.','Validate in separate spatial blocks and flag extrapolation.','vegetation land-cover biodiversity'],
 ['Regression analysis','Outcome, predictors and potential confounders','Define the estimand, select a model appropriate to the outcome and estimate uncertainty.','Inspect residuals, dependence and influential observations.',''],
 ['Survey research','Sampling frame and pilot questionnaire','Define the population, obtain consent, select a sample and document non-response.','Assess selection bias and account for the survey design.',''],
 ['Qualitative interviews','Consent protocol, topic guide and de-identified transcripts','Recruit relevant perspectives, conduct interviews and code recurring and contradictory themes.','Review coding decisions and protect participant identities.',''],
 ['Systematic review','Database queries, eligibility protocol and screening log','Search multiple sources, deduplicate, screen and extract comparable evidence.','Report exclusions, study quality and gaps in coverage.',''],
 ['Policy analysis','Official policy texts, implementation records and stakeholder evidence','Compare policy aims, instruments, resourcing and observed implementation.','Verify dates, jurisdiction and conflicting accounts.',''],
 ['Experimental design','Experimental units, treatments and outcome measurement protocol','Define controls and allocation, plan replication and record deviations.','Check attrition, baseline balance and uncertainty.','']
];
const key=s=>s.trim().toLowerCase();
function design(input){
 const area=input.focus?.trim()||'';
 const id=Object.keys(areas).find(k=>k===area||key(areas[k])===key(area));
 if(!area||!['question','area','period','deliverable'].every(k=>input[k]?.trim()))throw Error('Complete the research area, question, scope, dates and output.');
 const names=[...new Map([input.primary,input.secondary,...(input.additional||'').split(/\r?\n/)].filter(n=>n?.trim()).map(n=>[key(n),n.trim()])).values()];
 const plan=id?core.makePlan({...input,focus:id}):{
  title:area+' — research brief',
  summary:['Objective: '+input.question,'Scope: '+input.area,'Period: '+input.period,'Output: '+input.deliverable].join('\n'),
  sources:['Primary evidence for '+area+' covering '+input.area+' during '+input.period+'.','Independent studies with comparable definitions and populations.'],
  steps:['Define the study units, outcomes and inclusion criteria for '+area+'.','Document evidence selection, permissions and gaps.','Specify how the evidence will answer the research question.','Report uncertainty and limitations in the requested output.'],
  checks:['Check that the evidence covers the intended population and period.','Record assumptions and test plausible alternative explanations.']
 };
 const tags=new Set(id==='buildings'?['network']:['vegetation','land-cover','flood'].includes(id)?[id]:[]);
 if(names.length){
  plan.summary+='\nMethods: '+names.join(' + ');
  plan.steps=[];plan.checks=[];plan.sources=[];
  for(const name of names){
   const method=presets.find(m=>key(m[0])===key(name));
   if(method){
    plan.sources.push(method[1]);plan.steps.push(name+' — '+method[2]);plan.checks.push(method[3]);
    method[4].split(' ').filter(Boolean).forEach(tag=>tags.add(tag));
   }else{
    plan.sources.push('Identify inputs and a published protocol for '+name+'.');
    plan.steps.push('Custom method · '+name+'. Specify sampling, processing steps and expected outputs for '+area+'.');
    plan.checks.push('Document assumptions and independent validation criteria for '+name+'.');
   }
  }
  if(names.length>1)plan.steps.push('Explain how the approaches complement each other and how conflicting findings will be handled.');
 }
 return {...plan,methods:names,tags:[...tags]};
}
function attach(doc){
 for(const [id,items] of [['areas',suggestions],['approaches',presets.map(m=>m[0])]]){
  const list=doc.getElementById(id);if(list)for(const value of items)list.append(new Option(value,value));
 }
}
const api={areas,presets,design,attach};
if(typeof module==='object')module.exports=api;else root.GKMethods=api;
})(globalThis);
