(function(root){
'use strict';
const node=typeof module==='object';
const methods=node?require('./methods'):root.GKMethods;
const briefs=node?require('./brief'):root.GKBrief;
const aoi=node?require('./aoi'):root.GKAoi;
const commands={
 'build-methodology':['planner','Refine the study design'],
 'discover':['discovery','Find publications'],
 'find-data':['imagery','Search satellite imagery'],
 'generate-script':['scripts','Prepare a geospatial script'],
 'analyse-rainfall':['environment','Explore rainfall'],
 'create-map':['map','Start a map layout'],
 'review-map':['map','Open the map quality checklist'],
 'check-references':['integrity','Check a manuscript and references'],
 'export-project':['','Download the plan and notes']
};
function parse(text){
 const raw=text.trim();
 const command=raw.startsWith('/')?raw.split(/\s/)[0].slice(1).toLowerCase():null;
 if(command!==null&&!Object.hasOwn(commands,command))throw Error('Unknown command. Choose a command below.');
 const question=command===null?raw:raw.replace(/^\S+\s*/,'');
 if(!question)return {command};
 const years=question.match(/\b(?:18|19|20)\d{2}\b/g)||[];
 const area=question.match(/\b(?:in|across|near|within)\s+(.+?)(?=\s+(?:in|between|from|for|during|using|with|over|since|\d{4})\b|[?.!;]|$)/i)?.[1]||'';
 const focus=question.split(/\s+(?:in|across|near|within|between|from|using|during)\s+/i)[0];
 return {command,input:{focus:focus.slice(0,180),question,area:area.replace(/[, ]+$/,'').slice(0,180),
  period:years.slice(0,2).join('–'),bbox:'',deliverable:'Research brief',notes:'',metric:''}};
}
function suggest(text){
 const rules=[['rainfall',/rainfall|precipitation/i],['flood',/flood|inundat/i],['NDVI',/vegetation|NDVI/i],
  ['NDBI',/built.up|ndbi/i],['land-cover',/land.cover/i],['NDWI',/ndwi|surface water/i],['slope',/slope/i]];
 return rules.find(([,re])=>re.test(text))?.[0]||'';
}
function build(input){
 if(input.bbox)aoi.parse(input.bbox);
 const plan=methods.design(input),brief=briefs.build(input,plan);
 const text=input.focus+' '+input.question;
 const metric=input.metric||suggest(text);
 const year=Number(input.period.match(/\b(?:18|19|20)\d{2}\b/g)?.at(-1))||0;
 const landsat=/landsat/i.test(text)||(!/sentinel/i.test(text)&&year&&year<2017);
 const warning=!metric?'Choose an analysis before opening the script generator.':
  !['rainfall','land-cover','slope'].includes(metric)&&(landsat||year&&year<2017)?
   'This script uses Sentinel-2. For Landsat or earlier observations, use the data catalogue and follow the study design instead.':'';
 return {input,plan,brief,metric,year,landsat,warning};
}
function handoff(project,command){
 if(!Object.hasOwn(commands,command)||!commands[command][0])throw Error('Choose a workspace.');
 const {input,brief,year,metric,landsat,warning}=project;
 const tool=commands[command][0];
 if(tool==='scripts'&&warning)throw Error(warning);
 return {input:{...input,notes:''},query:brief.query,refs:[],tool,year,metric,
  collection:landsat?'landsat-c2-l2':'sentinel-2-l2a',copilot:true,review:command==='review-map',expires:Date.now()+1800000};
}
function report({plan,brief,input}){
 return ['GeoKloud Copilot',plan.title,'Proposed workflow · No analyses have been run.',
  ...briefs.sections(plan,brief).map(([title,lines])=>[title,...lines].join('\n')),
  'Study bounds · '+(input.bbox||'Not specified'),'Project notes\n'+input.notes].join('\n\n');
}
const api={commands,parse,build,handoff,report};
if(node)module.exports=api;else root.GKCopilot=api;
})(globalThis);
