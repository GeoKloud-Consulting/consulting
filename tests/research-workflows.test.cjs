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
