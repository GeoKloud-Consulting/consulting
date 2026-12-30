const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const S=require('../research/suite.js'),W=require('../research/workflows.js'),M=require('../research/methods.js');
test('every supported target generates a complete workflow',()=>{
 for(const [id,info] of Object.entries(W.catalogue)){
  const js=S.script('gee',id,'7,8,8,9','2024-01-01','2024-12-31');
  new vm.Script(js);assert.match(js,/Export.image.toDrive/);
  if(info.terrain)assert.doesNotMatch(js,/filterDate/);
  for(const target of ['python','qgis']){
   if(info.geeOnly){assert.throws(()=>S.script(target,id));continue;}
   const script=S.script(target,id);
   assert.match(script,/FileExistsError/);
   if(target==='qgis')assert.match(script,/addMapLayer/);
  }
 }
});
test('band formula, scale and custom selection are controlled',()=>{
 assert.equal(W.describe('NDRE').scale,20);
 assert.equal(W.describe('NDVI').scale,10);
 assert.equal(W.describe('CUSTOM',['B3','B12']).formula,'(B3 - B12) / (B3 + B12)');
 assert.throws(()=>W.describe('CUSTOM',['B3','B3']));
 assert.throws(()=>W.describe('CUSTOM',['B3','bad()']));
 assert.throws(()=>S.script('gee','slope','1,63,2,64'));
 assert.throws(()=>S.script('gee','constructor'));
});
const input={focus:'Maternal care access',question:'Assess travel time',area:'FCT',period:'2024',deliverable:'Access atlas'};
test('open areas, mixed methods, outputs and free text survive the brief',()=>{
 const p=M.design({...input,primary:'Network accessibility',secondary:'Participatory mapping'});
 assert.match(p.summary,/Access atlas/);assert.match(p.title,/Maternal care/);assert.ok(p.tags.includes('network'));
 assert.match(p.steps.join(' '),/Participatory mapping/);
 assert.equal(M.design({...input,primary:'Field survey',secondary:'field SURVEY'}).methods.length,1);
 assert.equal(M.design({...input,primary:'Survey research',additional:'Case studies\nInterviews'}).methods.length,3);
 assert.throws(()=>M.design({...input,focus:' '}));
 assert.match(M.design({...input,focus:'Flood extent and exposure'}).sources[0],/Sentinel-1/);
 for(const [primary] of M.presets)assert.doesNotMatch(M.design({...input,primary}).steps[0],/Custom method/);
});

test('Abuja urban change recognises combined methods, alternatives and comparable epochs',()=>{
 const p=M.design({
  focus:'Urban Land Use & Environmental Change / Geospatial Intelligence',
  primary:'Multi-temporal remote sensing & land-cover classification (NDVI / NDBI change detection)',
  question:'Assess built-up expansion, vegetation loss, and associated surface-temperature or flood-risk shifts across the study area.',
  area:'Abuja Municipal Area Council & peri-urban corridors, Nigeria',
  period:'2000–2025',deliverable:'Technical brief, validated land-cover/change maps, accuracy report, and policy recommendations'
 });
 const workflow=p.steps.join(' ');
 for(const term of ['2000, 2005, 2010, 2015, 2020, 2025','NDVI =','NDBI =','Random Forest','temperature changes','fixed flood hazard','hectares'])assert.ok(workflow.includes(term),term);
 assert.match(p.notes.join(' '),/Choose a temperature or flood/);
 assert.match(p.checks.join(' '),/confusion matrices/);
 assert.match(p.outputs.join(' '),/transition matrix/);
 assert.ok(p.datasets.some(d=>d.url==='https://earthexplorer.usgs.gov/'));
 assert.equal(p.steps.filter(step=>step.startsWith('Land-cover classification')).length,1);
});
test('subject guidance includes data access and validation across disciplines',()=>{
 for(const [focus,host,check] of [
  ['Economics','databank.worldbank.org','inflation'],
  ['Social sciences','microdata.worldbank.org','selection bias'],
  ['Agriculture','www.fao.org','harvests'],
  ['Climate variability','cds.climate.copernicus.eu','stations'],
  ['Public health','www.who.int','reporting completeness']
 ]){
  const plan=M.design({...input,focus,question:'Compare regions.'});
  assert.ok(plan.datasets.some(d=>new URL(d.url).hostname===host),focus);
  assert.ok(plan.checks.join(' ').includes(check),focus);
  assert.doesNotMatch(plan.steps.join(' '),/Landsat|composites/);
 }
 const joint=M.design({...input,focus:'Agriculture and climate',question:'How does rainfall affect maize yield?'});
 assert.match(joint.steps.join(' '),/Match seasonal weather/);
 const mixed=M.design({...input,focus:'Social sciences',question:'Survey responses and focus groups'});
 assert.match(mixed.steps.join(' '),/joint table/);
});
test('old periods, unsupported entries and evidence reviews are distinguished',()=>{
 const p=M.design({...input,focus:'Land-cover change',question:'Map built-up expansion',period:'1990–2000',primary:'Unlisted protocol'});
 assert.doesNotMatch(JSON.stringify(p),/Sentinel|WorldCover/);
 assert.match(p.notes.join(' '),/Unlisted protocol/);
 assert.throws(()=>M.design({...input,period:'2025–2000'}),/earlier year/);
 const review=M.design({...input,focus:'Systematic review of household surveys',question:'Review public health studies'});
 assert.doesNotMatch(review.steps.join(' '),/obtain consent|Calculate the chosen rate/);
 const general=M.design({...input,focus:'Open topic',question:'Describe the context',primary:'Custom protocol'});
 assert.match(general.notes.join(' '),/General plan only/);
 assert.ok(general.steps.length&&general.checks.length);
});
