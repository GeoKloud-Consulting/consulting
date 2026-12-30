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

const path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../research");
const pageNames=["index","capabilities","geospatial-analysis","research-design-review","policy-programme-design","project-delivery","tools","planner","doi","imagery","similarity","discovery","environment","integrity","scripts","enquiry","map"];
const pages=Object.fromEntries(pageNames.map(name=>[name,fs.readFileSync(path.join(root,name+".html"),"utf8")]));
const js=fs.readFileSync(path.join(root,"research.js"),"utf8");
const ids=html=>Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);

test("research centre has separate navigable pages, unique titles and current-location navigation",()=>{
  const titles=new Set();
  for(const [name,html] of Object.entries(pages)){
    assert.equal((html.match(/<h1\b/g)||[]).length,1,name);
    const title=html.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(!titles.has(title));titles.add(title);
    assert.match(html,/<nav aria-label="Research centre navigation">/);
    assert.match(html,/aria-current="(?:page|location)"/);
    const found=ids(html); assert.equal(new Set(found).size,found.length,name+" duplicate IDs");
    for(const m of html.matchAll(/\bhref="([^"]+)"/g)){
      const href=m[1];
      if(href==="./"||href==="../"||href.startsWith("../")||href.startsWith("https://")||href.startsWith("mailto:")) continue;
      if(href.startsWith("#")){assert.ok(found.includes(href.slice(1)),name+" missing anchor "+href);continue;}
      const dest=href.split(/[?#]/)[0];
      assert.ok(fs.existsSync(path.join(root,dest)), name+" broken link "+href);
    }
    for(const m of html.matchAll(/\bfor="([^"]+)"/g))assert.ok(found.includes(m[1]),name+" broken label "+m[1]);
  }
  for(const name of ["index","capabilities","tools"])assert.doesNotMatch(pages[name],/<form\b/);
  for(const name of ["planner","doi","imagery","similarity","enquiry"]){
    const html=pages[name];assert.equal((html.match(/<form\b/g)||[]).length,1,name);
    assert.match(html,/src="core.js" defer/);assert.match(html,/src="research.js" defer/);
    assert.ok(ids(html).includes(name+"-form"));
    if(name!=="enquiry"){assert.match(html,new RegExp('id="panel-'+name+'"'));assert.match(html,new RegExp('href="'+name+'\\.html" aria-current="page"'));}
  }
});
function simulatePage(name,{search="",storage=new Map(),blocked=false,researchApi=api,guide,download}={}){
  const html=pages[name],elements=new Map(),navigation=[];
  function el(id){
    const e={id,textContent:"",hidden:false,value:"",disabled:false,listeners:{},
      classList:{toggle(){}},addEventListener(type,handler){this.listeners[type]=handler;},
      replaceChildren(...children){this.children=children;},append(){},remove(){},click(){},
      removeAttribute(key){delete this[key];},focus(){},reset(){},options:[]};
    return e;
  }
  for(const id of ids(html))elements.set(id,el(id));
  if(elements.has("research-focus")){
    elements.get("research-focus").options=["land-cover","flood","buildings","vegetation","literature","proposal"].map(value=>({value}));
    elements.get("research-focus").value="land-cover";
  }
  const context={
    GKResearch:researchApi,GKMethods:guide,Blob,
    URL:{createObjectURL(blob){download(blob);return "blob:test";},revokeObjectURL(){}},setTimeout:fn=>fn(),
    document:{getElementById(id){return elements.get(id)||null;},createElement:el,body:{append(){}}},
    URLSearchParams,location:{search,assign(url){navigation.push(url);}},
    sessionStorage:{
      setItem(k,v){if(blocked)throw Error("Blocked");storage.set(k,v);},getItem(k){if(blocked)throw Error("Blocked");return storage.get(k)||null;},
      removeItem(k){if(blocked)throw Error("Blocked");storage.delete(k);}
    },
    FormData:class{constructor(form){return Object.entries(form.fields||{});}},Date,console
  };
  vm.runInNewContext(js,context,{filename:"research.js"});
  return {elements,storage,navigation};
}
test("page-scoped controller initialises every dedicated tool without missing DOM IDs",()=>{
  for(const name of ["planner","doi","imagery","similarity","enquiry"]){
    const {elements}=simulatePage(name);
    assert.equal(typeof elements.get(name+"-form").listeners.submit,"function");
  }
});
test("planner focus only accepts known options and enquiry handoff stays private and one-use",()=>{
  const p=simulatePage("planner",{search:"?focus=literature"});
  assert.equal(p.elements.get("research-focus").value,"literature");
  assert.equal(simulatePage("planner",{search:"?focus=invalid"}).elements.get("research-focus").value,"land-cover");
  const form=p.elements.get("planner-form");
  form.fields={focus:"literature",question:"Review research",area:"Nigeria",period:"2020–2025",deliverable:"Report"};
  form.listeners.submit({preventDefault(){},currentTarget:form});
  p.elements.get("plan-enquiry").listeners.click();
  assert.deepEqual(p.navigation,["enquiry.html"]);
  assert.equal(p.storage.size,1);
  const enquiry=simulatePage("enquiry",{storage:p.storage});
  assert.match(enquiry.elements.get("project").value,/Review research/);
  assert.equal(p.storage.size,0);
  assert.equal(simulatePage("enquiry",{storage:p.storage}).elements.get("project").value,"");
});
test("blocked storage keeps the generated brief and provides a useful fallback",()=>{
  const p=simulatePage("planner",{blocked:true});
  const form=p.elements.get("planner-form");
  form.fields={focus:"land-cover",question:"Study",area:"Nigeria",period:"2025",deliverable:"Report"};
  form.listeners.submit({preventDefault(){},currentTarget:form});
  p.elements.get("plan-enquiry").listeners.click();
  assert.equal(p.navigation.length,0);
  assert.match(p.elements.get("plan-status").textContent,/Download or copy/);
  assert.equal(p.elements.get("plan-result").hidden,false);
});
test("expired handoff is removed without populating the enquiry",()=>{
  const storage=new Map([["gkResearch.enquiry.v1",JSON.stringify({project:"stale project",expires:Date.now()-1})]]);
  const p=simulatePage("enquiry",{storage});
  assert.equal(p.elements.get("project").value,"");
  assert.equal(storage.size,0);
});


test("catalogue bounding boxes are retained only when valid and can be transferred privately",async()=>{
  const result=await api.searchImagery(query,async()=>response(200,{features:[
    {id:"valid",collection:query.collection,bbox:[7,8,8,9],properties:{"eo:cloud_cover":10}},
    {id:"invalid",collection:query.collection,bbox:[8,8,7,9],properties:{"eo:cloud_cover":10}}
  ]}));
  assert.deepEqual(result.scenes[0].bbox,[7,8,8,9]);assert.equal(result.scenes[1].bbox,null);
  const page=simulatePage("imagery",{researchApi:{...api,searchImagery:async()=>result}});
  const form=page.elements.get("imagery-form");form.fields=query;
  await form.listeners.submit({preventDefault(){},currentTarget:form});
  assert.equal(page.elements.get("imagery-map").disabled,false);
  page.elements.get("imagery-map").listeners.click();
  assert.deepEqual(page.navigation,["map.html"]);
  const transferred=JSON.parse(page.storage.get("gkResearch.map.v1"));
  assert.equal(transferred.scenes.length,1);assert.equal(transferred.scenes[0].id,"valid");
});


test("all pages keep one main header without a redundant utility strip",()=>{
  for(const [name,html] of Object.entries(pages)){
    assert.doesNotMatch(html,/class="utility-bar"/,name);
    assert.equal((html.match(/<header class="site-header">/g)||[]).length,1,name);
    assert.match(html,/<b>GeoKloud Consulting<\/b>/, name);
    assert.match(html,/<b>GeoKloud Consulting<\/b><small>Research &amp; Intelligence Centre<\/small>/,name);
    assert.match(html,/<footer[^>]*class="site-footer"[^>]*>[\s\S]*?href="\.\.\/geospatial-calculator\/"[\s\S]*?href="https:\/\/academy\.geokloudconsulting\.com\//,name);
  }
});



test("imagery returns actual public image assets and does not rewrite requester-pays S3 URLs",async()=>{
  const publicBase="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/AB/2025/1/scene/";
  const raw={
    thumbnail:{href:publicBase+"thumb.jpg",type:"image/jpeg"},
    visual:{href:publicBase+"visual.tif",type:"image/tiff",title:"Visual image","file:size":1200000},
    red:{href:publicBase+"B04.tif",type:"image/tiff"},
    nir:{href:"s3://sentinel-s2-l2a/tiles/32/T/AB/2025/1/1/0/R10m/B08.jp2"},
    malicious:{href:"https://evil.example/images/file.tif"},
    queryToken:{href:publicBase+"secret.tif?token=secret"},
    svg:{href:publicBase+"a.svg"},
    wrongPath:{href:"https://sentinel-cogs.s3.us-west-2.amazonaws.com/arbitrary/file.tif"}
  };
  const r=await api.searchImagery(query,async()=>response(200,{features:[{id:"scene",collection:query.collection,bbox:[7,8,8,9],properties:{"eo:cloud_cover":10},assets:raw}]}));
  const files=r.scenes[0].assets;
  assert.deepEqual(files.map(f=>f.key),["thumbnail","visual","red","nir"]);
  assert.equal(files[0].href,raw.thumbnail.href);assert.equal(files[0].preview,true);assert.equal(files[1].format,"GeoTIFF");
  assert.equal(files[1].bytes,1200000);assert.equal(files[3].access,"aws");assert.equal(files[3].href,raw.nir.href);
  assert.deepEqual(api.extractSceneAssets({assets:{red:raw.red}},"landsat-c2-l2"),[]);
  const landsat=api.extractSceneAssets({assets:{red:{href:"https://landsatlook.usgs.gov/data/collection02/level-2/standard/scene/red.TIF"},nir:{href:"s3://usgs-landsat/collection02/level-2/nir.TIF"}}},"landsat-c2-l2");
  assert.deepEqual(landsat.map(a=>a.access),["provider","aws"]);
});
test("image search UI advertises original source assets and never proxies large GeoTIFFs",()=>{
  assert.match(pages.imagery,/Download asset manifest/);
  assert.match(js,/Open \/ download/);
  assert.match(js,/Load scene preview/);
  assert.match(js,/GeoKloud does not automatically download them/);
});

test('research footers link to the three official social channels under the email',()=>{
  for(const file of fs.readdirSync(root).filter(f=>f.endsWith('.html')&&!['paper.html','approach.html'].includes(f))){
    const html=fs.readFileSync(path.join(root,file),'utf8');
    const nav=html.match(/geokloudconsulting@gmail.com<\/a>\s*<nav class="footer-social"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(nav,file);
    assert.deepEqual([...nav[1].matchAll(/href="([^"]+)" target="_blank" rel="noopener noreferrer"/g)].map(m=>m[1]),[
      'https://www.youtube.com/@GeoKloudAcademy','https://wa.me/2347070843632','https://www.linkedin.com/company/geokloud-consulting'
    ]);
  }
});

test('main navigation stays consistent and retired bookmarks lead to project delivery',()=>{
  for(const [name,html] of Object.entries(pages)){
    const nav=html.match(/<nav aria-label="Research centre navigation">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),['./','capabilities.html','tools.html','enquiry.html'],name);
    assert.doesNotMatch(html,/href="approach\.html|Methods &amp; sources/i,name);
  }
  assert.match(fs.readFileSync(path.join(root,'approach.html'),'utf8'),/url=project-delivery\.html/);
  assert.equal(pages["project-delivery"].match(/<ol class="process">([\s\S]*?)<\/ol>/)[1].match(/<li>/g).length,4);
  assert.match(pages.map,/nearest-neighbour/);
  assert.match(pages.imagery,/Earth Search/);
  assert.match(pages.doi,/DataCite/);
});
test("Overview opens matching Yola study areas for the two Sentinel-2 periods",()=>{
  const overview=fs.readFileSync(path.join(__dirname,"../research/index.html"),"utf8");
  for(const [slug,start,end] of [["feb","2026-02-01","2026-02-28"],["sep","2026-09-01","2026-09-30"]]){
    const search="?study=yola-"+slug;
    assert.ok(overview.includes('href="imagery.html'+search+'#imagery-form"'));
    const {elements}=simulatePage("imagery",{search});
    assert.deepEqual(["collection","bbox","start-date","end-date","cloud"].map(id=>elements.get(id).value),
      ["sentinel-2-l2a","12.25, 9.1, 12.65, 9.45",start,end,"40"]);
  }
  const box=search=>simulatePage("imagery",{search}).elements.get("bbox").value;
  assert.equal(box("?study=unknown"),box(""));
});
test("Overview and directory have four separate destinations with matching consultation requests",()=>{
  const section=pages.index.split('<section id="capabilities"')[1].split('</section>')[0];
  const directory=pages.capabilities.split('id="capabilities"')[1].split('</section>')[0];
  const services=[
    ['geospatial-analysis','spatial','Geospatial intelligence'],
    ['research-design-review','evidence','Scientific research'],
    ['policy-programme-design','policy','Proposal and policy intelligence'],
    ['project-delivery','project-delivery','Project delivery']
  ];
  for(const html of [section,directory]){
    assert.deepEqual([...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),services.map(([page])=>page+'.html'));
  }
  for(const [page,service,area] of services){
    const search='?service='+service;
    assert.ok(pages[page].includes('href="enquiry.html'+search+'"'));
    assert.ok(pages[page].includes('rel="canonical" href="https://geokloudconsulting.com/research/'+page+'.html"'));
    assert.ok(pages.enquiry.includes('<option>'+area+'</option>'));
    assert.equal(simulatePage('enquiry',{search}).elements.get('enquiry-service').value,area);
  }
});
test('planner renders local guidance and exports the same sources, workflow and checks',async()=>{
  const guide=require('../research/methods.js');
  let file;
  const {elements}=simulatePage('planner',{guide,download:blob=>{file=blob;}});
  const form=elements.get('planner-form');
  form.fields={focus:'Urban land use',question:'Track built-up expansion and vegetation loss',area:'Abuja',period:'2000–2025',deliverable:'Report',primary:'NDVI / NDBI change detection'};
  form.listeners.submit({preventDefault(){},currentTarget:form});
  assert.equal(elements.get('plan-result').hidden,false);
  assert.equal(elements.get('plan-access').hidden,false);
  elements.get('plan-download').listeners.click();
  const text=await file.text();
  const plan=guide.design(form.fields);
  for(const group of ['notes','sources','steps','checks','outputs']){
    assert.deepEqual(elements.get('plan-'+group).children.map(el=>el.textContent),plan[group]);
    for(const item of plan[group])assert.ok(text.includes(item));
  }
  for(const item of plan.datasets)assert.ok(text.includes(item.url));
  form.listeners.input();
  assert.equal(elements.get('plan-result').hidden,true);
});
