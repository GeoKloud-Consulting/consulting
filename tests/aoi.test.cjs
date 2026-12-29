const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const A=require('../research/aoi.js'),V=require('../research/vector-import.js'),M=require('../research/map-core.js');
const {workflow,rainRows}=require('../research/environment.js');
test('corner order, point padding, invalid and oversize areas',()=>{
 assert.deepEqual(A.corners({lng:8,lat:9},{lng:7,lat:7}),[7,7,8,9]);
 assert.deepEqual(A.fileBounds([7,9,7,9]),[6.995,8.995,7.005,9.005]);
 for(const input of ['7,,8,9','2,2,8,4','2,5,4,4','2,3,2,4','1,2,3,4);'])assert.throws(()=>A.parse(input));
});
test('whole years, leap days and year to date',()=>{
 const dates=(m,y,s,e)=>A.dates(m,y,s,e,'2026-07-01');
 assert.equal(dates('year','2026').end,'2026-07-01');
 assert.equal(dates('year','2024').end,'2024-12-31');
 assert.throws(()=>dates('range','','2025-02-29','2025-03-01'));
 assert.throws(()=>dates('range','','2025-01-01','2026-06-01'));
 assert.throws(()=>dates('year','2027'));
});
test('rain excludes missing days and keeps zeros',()=>{
 assert.deepEqual(rainRows({properties:{parameter:{PRECTOTCORR:{20240101:0,20240102:-999,20240103:4}}}},'2024-01-01','2024-01-03'),[['2024-01-01',0],['2024-01-03',4]]);
});
test('four workflows include the exact bounds and inclusive end date',()=>{
 for(const kind of ['vegetation','land-cover','rainfall','flood']){
  const js=workflow(kind,[7,8,8,9],'2024-01-01','2024-12-31');
  new vm.Script(js);assert.match(js,/Rectangle\(\[7,8,8,9\]/);assert.match(js,/2024-12-31'\).advance/);
 }
 assert.throws(()=>workflow('rainfall','2,3,4,5);','2024-01-01','2024-02-01'));
});
test('CSV uploads retain quoted attributes, reject missing coordinates and oversized files',async()=>{
 const raw=await V.read([{name:'points.CSV',size:80,text:async()=>'Latitude,Name,Longitude\r\n9,"Road, A",7\r\n8,"B ""two""",6'}]);
 const layer=M.normalizeGeoJSON(raw);
 assert.deepEqual(layer.bounds,[6,8,7,9]);assert.equal(layer.features[0].properties.Name,'Road, A');
 assert.equal(layer.features[1].properties.Name,'B "two"');
 assert.throws(()=>V.csv('lon,lat\n,9'));
 assert.throws(()=>M.normalizeGeoJSON(V.csv('x,y\n7,234')));
 await assert.rejects(V.read([{name:'big.csv',size:5e6}]));
 await assert.rejects(V.read([{name:'side.dbf',size:0,arrayBuffer:async()=>new ArrayBuffer(0)}]),/shp/);
 assert.throws(()=>V.kml('<!DOCTYPE kml>'));
});
test('spatial import is wired across pages and impact is paused',()=>{
 for(const page of ['environment','imagery','scripts','map']){
  const html=fs.readFileSync('research/'+page+'.html','utf8');
  assert.match(html,/vector-import.js/);assert.match(html,/\.kml,.csv,.zip,.shp/);
  if(page!=='map')assert.match(html,/id="aoi-map"/);
 }
 for(const file of ['index.html','research/index.html','opportunities/index.html'])assert.doesNotMatch(fs.readFileSync(file,'utf8'),/href="[^"]*impact\//);
});
