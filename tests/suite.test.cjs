const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),S=require('../research/suite.js');
const read=f=>fs.readFileSync('research/'+f,'utf8');
test('all six tools can request a scoped quote with no client documents in the URL',()=>{
 for(const [page,[name,category]] of Object.entries(S.services)){
  const html=read(page+'.html');
  assert.ok(read('tools.html').includes('href="'+page+'.html"'));
  assert.ok(html.includes('href="enquiry.html?quote='+page+'"'));
  const fields={'service-request':{},project:{value:''},'enquiry-service':{}};
  vm.runInNewContext(read('suite-ui.js'),{GKSuite:S,URLSearchParams,location:{search:'?quote='+page},document:{getElementById:id=>fields[id]}});
  assert.equal(fields['enquiry-service'].value,category);
  assert.ok(fields.project.value.includes(name.toLowerCase()));
  assert.ok(read('enquiry.html').includes('<option>'+category+'</option>'));
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  for(const [,id] of html.matchAll(/for="([^"]+)"/g))assert.ok(html.includes('id="'+id+'"'));
 }
});
test('citation consistency flags missing, duplicated, uncited and unnumbered rows',()=>{
 const result=S.checkCitations('Study [R1] [3]','[1] A\n[2] B\n[2] B\nC');
 assert.match(result,/Missing references: 3/);assert.match(result,/Repeated reference IDs: 2/);
 assert.match(result,/Uncited references: 2/);assert.match(result,/Unnumbered entries: 4/);
 assert.throws(()=>S.checkCitations('(Smith, 2022)','[1] Smith'));
});
test('environmental values preserve negative NDVI and validate units and ranges',()=>{
 assert.deepEqual(S.series('label,value\nMay,-0.5','vegetation'),[['May',-.5]]);
 assert.throws(()=>S.series('Water,60\nOther,50','land-cover'));
 assert.throws(()=>S.series('A,-1','flood'));
 assert.throws(()=>S.series('A,3\nA,4','rainfall'));
 assert.match(S.rainfall(9.08,7.4,'2025-01-01','2025-01-05'),/PRECTOTCORR/);
 assert.throws(()=>S.rainfall(-91,7,'2025-01-01','2025-01-05'));
});
test('workflow templates bind correct bands, reject code injection and include the end date',()=>{
 for(const t of ['python','gee','qgis'])for(const m of ['NDVI','NDWI']){
  const code=S.script(t,m,'7,8,8,9','2024-02-01','2024-02-29');
  assert.ok(code.includes('B8')&&code.includes(m==='NDVI'?'B4':'B3'));
  if(t==='gee'){new vm.Script(code);assert.match(code,/2024-03-01/);}
 }
 assert.throws(()=>S.script('gee','NDVI','7,8,8,9);alert(1)','2025-01-01','2025-01-02'));
});
