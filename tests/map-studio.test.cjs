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
  for(const m of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);
  assert.match(html,/src="map-core.js" defer/);assert.match(html,/src="map-studio.js" defer/);assert.match(html,/width="1800" height="1200"/);
  assert.doesNotMatch(html,/<form\b/);
});
function mockMap(storage=new Map()){
  const elements=new Map(),drawn=[];
  for(const m of html.matchAll(/\bid="([^"]+)"/g)){
    elements.set(m[1],{value:"",textContent:"",disabled:false,checked:false,options:[],classList:{toggle(){}},handlers:{},
      addEventListener(k,h){this.handlers[k]=h;},replaceChildren(...options){this.options=options;this.value=options[0]?.value||"";}});
  }
  const initial={"map-title":"Map layout","map-source":"","map-colour":"#1b5689","map-background":"#eaf2f9","map-opacity":"40","map-stroke":"4","map-raster-opacity":"100"};
  for(const [id,v] of Object.entries(initial))elements.get(id).value=v;
  const ctx=new Proxy({measureText:s=>({width:String(s).length*14}),fillText:s=>drawn.push(s)},{get(target,p){return p in target?target[p]:()=>{};}});
  elements.get("map-canvas").getContext=()=>ctx;
  const sandbox={GKVector:require("../research/vector-import.js"),GKMap:M,document:{getElementById:id=>elements.get(id)},sessionStorage:{getItem:k=>storage.get(k)||null,removeItem:k=>storage.delete(k)},Date,Map,Option:class{constructor(text,value){this.text=text;this.value=value;}}};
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
test('Add to map waits for a click, fits the selected layer and reports failed replacement beside the picker',async()=>{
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
