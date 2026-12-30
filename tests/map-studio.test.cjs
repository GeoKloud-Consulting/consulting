const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const M=require("../research/map-core.js");
const polygon={type:"Feature",properties:{Class:"Vegetation"},geometry:{type:"Polygon",coordinates:[[[7,8],[8,8],[8,9],[7,8]]]}};
const point={type:"Feature",properties:{Class:"Water"},geometry:{type:"Point",coordinates:[7.5,8.5]}};
test("GeoJSON validates coordinate ranges and geometry budgets",()=>{
  const n=M.normalizeGeoJSON({type:"FeatureCollection",features:[polygon,point]});
  assert.deepEqual(n.bounds,[7,8,8,9]);assert.equal(n.positions,5);
  assert.deepEqual(M.fields(n),["Class"]);assert.equal(M.categoryList(n,"Class","#1b5689").length,2);
  assert.throws(()=>M.normalizeGeoJSON({type:"Point",coordinates:[181,0]}));
  assert.throws(()=>M.normalizeGeoJSON({type:"Point",coordinates:[1,90]}));
  assert.throws(()=>M.normalizeGeoJSON({type:"Polygon",coordinates:[[[7,8],[8,8],[8,9],[7,9]]]}));
  assert.throws(()=>M.normalizeGeoJSON({type:"FeatureCollection",features:Array(501).fill(point)}));
  assert.throws(()=>M.normalizeGeoJSON({type:"MultiPoint",coordinates:[[-170,0],[170,0]]}));
});
test("scene bounds and local raster bounds are not fabricated or silently reprojected",()=>{
  const c=M.sceneCollection([{id:"ok",bbox:[7,8,8,9],cloud:10},{id:"bad",bbox:[9,8,7,9]}]);
  assert.equal(c.features.length,1);assert.equal(c.features[0].properties.Scene,"ok");
  assert.throws(()=>M.sceneCollection([{id:"none",bbox:null}]));
  assert.deepEqual(M.parseBounds("7,8,8,9"),[7,8,8,9]);
  for(const v of ["7,,8,9","8,8,7,9","-170,0,170,1","0,0,1,90"])assert.throws(()=>M.parseBounds(v));
});
test("map projection centres bounds, north is up, and scale bar matches geometry",()=>{
  const view={x:0,y:0,width:1200,height:800},t=M.transform([7,8,8,9],view);
  assert.deepEqual(t.project([7.5,8.5]),[600,400]);
  assert.ok(t.project([7,9])[1]<t.project([7,8])[1]);
  const scale=M.scaleBar(t.factor,220);
  assert.ok(scale.pixels<=220);assert.equal(scale.pixels,scale.km*t.factor);
  assert.deepEqual(M.unionBounds([7,8,8,9],[6,7,9,10]),[6,7,9,10]);
  assert.deepEqual(M.rasterLegend("#26875d | Vegetation"),[{color:"#26875d",label:"Vegetation"}]);
  assert.throws(()=>M.rasterLegend("invalid"));
});
const root=path.resolve(__dirname,"../research"),html=fs.readFileSync(path.join(root,"map.html"),"utf8"),js=fs.readFileSync(path.join(root,"map-studio.js"),"utf8");
test("map page contains the controls and independent defer scripts",()=>{
  for(const m of js.matchAll(/(?:\$|on)\(['"]([^'"]+)['"]/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
  assert.match(html,/src="map-core.js" defer/);assert.match(html,/src="map-studio.js" defer/);assert.match(html,/width="1800" height="1200"/);
  assert.doesNotMatch(html,/<form\b/);
});
function mockMap(storage=new Map()){
  const elements=new Map(),drawn=[];
  for(const m of html.matchAll(/\bid="([^"]+)"/g)){
    elements.set(m[1],{value:"",textContent:"",disabled:false,checked:false,options:[],classList:{toggle(){}},handlers:{},append(...children){this.options.push(...children);},
      addEventListener(k,h){this.handlers[k]=h;},replaceChildren(...options){this.options=options;this.value=options[0]?.value||"";}});
  }
  const initial={"map-title":"Map layout","map-source":"","map-colour":"#1b5689","map-background":"#eaf2f9","map-opacity":"40","map-stroke":"4","map-raster-opacity":"100"};
  for(const [id,v] of Object.entries(initial))elements.get(id).value=v;
  const ctx=new Proxy({measureText:s=>({width:String(s).length*14}),fillText:s=>drawn.push(s)},{get(target,p){return p in target?target[p]:()=>{};}});
  elements.get("map-canvas").getContext=()=>ctx;
  const sandbox={GKDesign:require("../research/map-design.js"),GKRender:require("../research/map-render.js"),GKVector:require("../research/vector-import.js"),GKMap:M,document:{getElementById:id=>elements.get(id),createElement:()=>({setAttribute(){},append(){},addEventListener(){}})},sessionStorage:{getItem:k=>storage.get(k)||null,removeItem:k=>storage.delete(k)},Date,Map,Option:class{constructor(text,value){this.text=text;this.value=value;}}};
  vm.runInNewContext(js,sandbox,{filename:"map-studio.js"});
  return {elements,drawn};
}
test("sample draws a clearly labelled map, and clearing disables export",()=>{
  const p=mockMap();
  p.elements.get("map-sample").handlers.click();
  assert.equal(p.elements.get("map-export").disabled,false);
  assert.ok(p.drawn.some(x=>String(x).includes("Synthetic demonstration")));
  assert.match(p.elements.get("map-info").textContent,/3 vector feature/);
  p.elements.get("map-clear").handlers.click();assert.equal(p.elements.get("map-export").disabled,true);
});
test("scene transfer is one-use, draws catalogue bounds and labels limitations",()=>{
  const storage=new Map([["gkResearch.map.v1",JSON.stringify({expires:Date.now()+10000,scenes:[{id:"S2-scene",date:"2025-01-01",cloud:10,bbox:[7,8,8,9]}]})]]);
  const p=mockMap(storage);assert.equal(storage.size,0);
  assert.equal(p.elements.get("map-export").disabled,false);
  assert.ok(p.drawn.some(x=>String(x).includes("not satellite pixels")));
  assert.match(p.elements.get("map-info").textContent,/Catalogue bounding boxes/);
});

test('large map export redraws at 3600 by 2400 and restores preview dimensions',()=>{
 const {elements}=mockMap(),canvas=elements.get('map-canvas');
 elements.get('map-sample').handlers.click();
 elements.get('map-size').value='2';
 let size;
 canvas.toBlob=()=>{size=[canvas.width,canvas.height];};
 elements.get('map-export').handlers.click();
 assert.deepEqual(size,[3600,2400]);
 assert.deepEqual([canvas.width,canvas.height],[1800,1200]);
});
test('Add to map waits for a click, fits the selected layer and reports failed import beside the picker',async()=>{
 const {elements}=mockMap(),picker=elements.get('map-vector'),add=elements.get('map-vector-load');
 picker.files=[{name:'points.csv',size:40,text:async()=>'lon,lat\n7,9\n8,8'}];
 picker.handlers.change();
 assert.equal(add.disabled,false);assert.equal(elements.get('map-export').disabled,true);
 await add.handlers.click();
 assert.match(elements.get('vector-note').textContent,/2 feature/);
 assert.equal(elements.get('map-export').disabled,false);
 picker.files=[{name:'bad.csv',size:5,text:async()=>'oops'}];picker.handlers.change();
 await add.handlers.click();assert.match(elements.get('vector-note').textContent,/CSV/);
 assert.equal(add.disabled,false);assert.equal(elements.get('map-export').disabled,false);
});

const D=require('../research/map-design.js');
test('batch import separates polygon layers, assigns frames and keeps prior work if a file fails',async()=>{
 const {elements,drawn}=mockMap(),get=id=>elements.get(id);
 const layer=name=>({name,size:250,text:async()=>JSON.stringify(polygon)});
 async function add(files){
  get('map-vector').files=files;
  get('map-vector').handlers.change();
  await get('map-vector-load').handlers.click();
 }
 await add([layer('one.geojson'),layer('two.geojson')]);
 assert.equal(get('layers').options.length,2);
 await add([layer('three.geojson'),{name:'invalid.csv',size:4,text:async()=>'oops'}]);
 assert.match(get('vector-note').textContent,/CSV/);
 assert.equal(get('layers').options.length,2);
 get('layout').value='compare';get('layout').handlers.change();
 for(const letter of ['A','B'])assert.ok(drawn.some(t=>t.startsWith(letter+'   /')));
 assert.equal(get('map-export').disabled,false);
 get('visibility').handlers.click();assert.equal(get('map-export').disabled,true);
 get('visibility').handlers.click();assert.equal(get('map-export').disabled,false);
 get('layout').value='study';get('layout').handlers.change();
 assert.ok(drawn.includes('Study area locator'));
 get('remove').handlers.click();assert.equal(get('layers').options.length,1);
});
test('group matching shapefile parts separately from unrelated layers',()=>{
 const files=['a.shp','b.shp','A.dbf','a.prj','b.shx','sites.csv'].map(name=>({name}));
 assert.deepEqual(D.groups(files).map(g=>g.length),[3,2,1]);
});
test('legend edits retain feature mapping and graduated values handle missing observations',()=>{
 const l=D.layer({features:[-5,0,5,null,0].map(v=>({...polygon,properties:{v}}))},'Change','sample',0);
 l.mode='categories';l.field='v';
 l.edits.set(1,{label:'Stable',color:'#ffffff'});
 const result=D.classify(l);
 assert.equal(result.entries[result.indexes[4]].label,'Stable');
 assert.equal(result.entries[result.indexes[1]].color,'#ffffff');
 l.mode='graduated';l.edits.clear();
 assert.deepEqual(D.classify(l).indexes,[0,2,4,5,2]);
 assert.equal(D.classify(l).entries[5].label,'No data');
});
test('polygon label remains outside the hole',()=>{
 const ring=(a,b)=>[[a,a],[a,b],[b,b],[b,a],[a,a]];
 const [x,y]=D.anchor({type:'Polygon',coordinates:[ring(0,10),ring(1,9)]});
 assert.ok(x>0&&x<10&&y>0&&y<10&&(x<1||x>9||y<1||y>9));
});
test('Earth Engine handoff validates dates, location and inclusive end date',()=>{
 const b=[7,8,8,9],s=D.earth(b,'2024-01-01','2024-02-29','infrared');
 new vm.Script(s);
 assert.match(s,/B8,B4,B3/);assert.match(s,/advance\(1, 'day'\)/);
 assert.match(s,/Export.image.toDrive/);
 assert.throws(()=>D.earth(b,'2023-02-29','2024-01-01'));
 assert.throws(()=>D.earth([7,8,7,9],'2023-01-01','2024-01-01'));
});
test('bundled regional basemap decodes and includes Abuja',async()=>{
 require('../research/map-atlas.js');
 const atlas=await D.atlas(globalThis.GKAtlas);
 assert.ok(atlas.places.some(p=>p[2]==='Abuja'));
 assert.ok(atlas.groups.every(g=>g.length>0));
});

test('sequential imports accept 774 polygons and a large CSV, preserving earlier layers on errors',async()=>{
 const {elements}=mockMap(),get=id=>elements.get(id);
 async function add(name,body){
  get('map-vector').files=[{name,size:body.length,text:async()=>body}];
  get('map-vector').handlers.change();
  await get('map-vector-load').handlers.click();
  return get('vector-note').textContent;
 }
 const collection=n=>JSON.stringify({type:'FeatureCollection',features:Array(n).fill(polygon)});
 await add('boundary.geojson',collection(1));
 assert.match(await add('districts.geojson',collection(774)),/774 feature/);
 assert.match(await add('sites.csv','lon,lat\n'+'7,9\n'.repeat(600)),/600 feature/);
 assert.match(await add('empty.geojson',collection(0)),/empty.geojson.*empty/);
 assert.match(await add('large.geojson',collection(10001)),/large.geojson.*10,001.*10,000/);
 assert.equal(get('layers').options.length,3);
 assert.equal(get('map-export').disabled,false);
});
test('Map Studio accepts the upper feature limit and distinguishes malformed collections',()=>{
 const fc={type:'FeatureCollection',features:Array(10000).fill(point)};
 assert.equal(M.normalizeGeoJSON(fc,true).features.length,10000);
 assert.throws(()=>M.normalizeGeoJSON({type:'FeatureCollection'},true),/features array/);
});

test('publication figures preserve credits, remove the title banner and restore the original title',()=>{
 const {elements,drawn}=mockMap(),get=id=>elements.get(id);
 get('map-sample').handlers.click();
 get('map-title').value='Original title';
 function change(layout){
  drawn.length=0;get('layout').value=layout;get('layout').handlers.change();
 }
 for(const type of ['publication','study','compare']){
  get('caption-only').checked=type!=='publication';
  change(type);
  assert.equal(get('title-controls').hidden,true);
  assert.equal(get('map-export').disabled,false);
  assert.doesNotMatch(drawn.join(' '),/Original title|MAP STUDIO|Map layout/i);
  assert.match(drawn.join(' '),/Source: Synthetic demonstration/);
  assert.ok(drawn.includes('Legend'));
  if(type==='study')assert.ok(drawn.includes('Study area locator'));
  if(type==='compare')assert.ok(drawn.some(t=>t.startsWith('A   /')));
 }
 change('single');
 assert.equal(get('title-controls').hidden,false);
 assert.ok(drawn.includes('Original title'));
});

test('each template draws a single GeoKloud credit below the scale and above the source footer',()=>{
 const {elements}=mockMap(),get=id=>elements.get(id),calls=[];
 get('map-canvas').getContext().fillText=(...args)=>calls.push(args);
 get('map-sample').handlers.click();
 for(const type of ['single','study','compare','publication']){
  calls.length=0;
  get('layout').value=type;get('layout').handlers.change();
  const find=re=>calls.find(([t])=>re.test(t));
  assert.ok(!find(/MAP STUDIO|^THEMATIC MAP$|^STUDY AREA$|^COMPARISON$/));
  assert.ok(!find(/WGS84|Local equirectangular|Scale at frame centre/));
  assert.equal(calls.filter(([t])=>t.includes('Synthetic demonstration')).length,1);
  const [,x,y]=find(/approximate/);
  const [,cx,cy]=find(/^Map by GeoKloud Consulting$/);
  const [,dx,dy]=find(/^Research & Intelligence Centre$/);
  assert.equal(cx,x);assert.equal(dx,x);
  assert.ok(y<cy&&cy<dy&&dy<find(/^Source:/)[2]);
  assert.equal(calls.filter(([t])=>t.includes('Research & Intelligence Centre')).length,1);
 }
});
