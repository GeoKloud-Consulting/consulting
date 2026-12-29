const {test}=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs");
const api=require("../research/core.js");
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
test("planner scopes each research focus and includes validation",()=>{
  for(const focus of ["land-cover","flood","buildings","vegetation","literature","proposal"]){
    const p=api.makePlan({focus,question:"Objective",area:"Scope",period:"Dates",deliverable:"Report"});assert.match(p.summary,/Scope/);assert.ok(p.steps.length>=4&&p.checks.length>=2);
  }assert.throws(()=>api.makePlan({focus:"flood"}));
});
test("DOI normalisation and fixed destination",()=>{
  assert.equal(api.normalizeDoi("https://doi.org/10.1038/NATURE14539"),"10.1038/nature14539");
  for(const v of ["https://evil.test/10.1234/a","https://doi.org/10.1234/a?foo=bar","10.1234/a/../b","10.1234/","10.1234/a#b"])assert.throws(()=>api.normalizeDoi(v));
});
test("DOI registry fallback, offline vs absent and comparison",async()=>{
  let calls=[];
  const record=await api.lookupDoi("10.1234/test",async(u,o)=>{calls.push(u);assert.equal(o.credentials,"omit");return calls.length===1?response(404):response(200,{data:{attributes:{doi:"10.1234/test",titles:[{title:"Example"}],creators:[{name:"A B",familyName:"B"}],publicationYear:2025}}});});
  assert.equal(record.registry,"DataCite");assert.equal(record.title,"Example");assert.match(calls[1],/^https:\/\/api.datacite.org\/dois\//);
  assert.deepEqual(api.compareMetadata(record,{title:"Example",author:"C",year:2025}).map(c=>c.state),["match","differs","match"]);
  assert.equal((await api.lookupDoi("10.1234/test",async()=>response(404))).state,"not_found");
  assert.equal((await api.lookupDoi("10.1234/test",async()=>response(429))).state,"unavailable");
});
const query={collection:"sentinel-2-l2a",bbox:"7.25, 8.8, 7.65, 9.2",start:"2025-01-01",end:"2025-02-28",cloud:"30"};
test("imagery limits coordinate, date and collection inputs",()=>{
  const u=new URL(api.buildImageryQuery(query).url);assert.equal(u.host,"earth-search.aws.element84.com");assert.equal(u.searchParams.get("limit"),"10");
  for(const patch of [{bbox:"1,2,1,3"},{bbox:"0,,1,2"},{bbox:"-10,0,10,1"},{start:"2025-02-30"},{start:"2020-01-01"},{cloud:""},{collection:"arbitrary"}])assert.throws(()=>api.buildImageryQuery({...query,...patch}));
});
test("only in-scope cloud-cover scene records returned",async()=>{
  const features=Array.from({length:15},(_,i)=>({id:"id-"+i,collection:query.collection,properties:{"eo:cloud_cover":i===0?40:10,datetime:"2025-01-01T00:00:00Z"}}));
  features.unshift({id:"bad",collection:"other",properties:{"eo:cloud_cover":1}});
  const r=await api.searchImagery(query,async()=>response(200,{features}));assert.equal(r.scenes.length,10);assert.equal(r.scenes[0].id,"id-1");assert.ok(r.scenes.every(s=>s.url.startsWith("https://earth-search.aws.element84.com/")));
});
test("text overlap is directional, normalised, bounded and does not double count",()=>{
  const a="One two three four five six seven eight nine ten";
  const r=api.compareText(a,a.toUpperCase()+" plus bonus unrelated additional words"); assert.equal(r.draftCoverage,100);assert.equal(r.sourceCoverage,100*10/15);assert.ok(r.examples.length);
  assert.equal(api.compareText(a,"red orange yellow green blue indigo violet black white brown").draftCoverage,0);
  assert.throws(()=>api.compareText("short",a));assert.throws(()=>api.compareText("x".repeat(30001),a));
});
test("all literal controller IDs exist and scripts defer",()=>{
  const html=fs.readFileSync("research/index.html","utf8"),js=fs.readFileSync("research/research.js","utf8");
  for(const m of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
  for(const name of ["planner","doi","imagery","similarity"])assert.ok(html.includes('id="panel-'+name+'"'));
  assert.match(html,/src="core.js" defer/);assert.match(html,/src="research.js" defer/);
});
