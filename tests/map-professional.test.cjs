const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const get=n=>require('../research/'+n+'.js'),D=get('map-design'),M=get('map-core'),O=get('map-output'),S=get('map-spatial'),R=get('map-render');
test('natural breaks separate clusters, manual bounds are strict, quantile ties stay together',()=>{
 const v=[1,1,2,50,51,100,101,180,181,300,301];
 assert.deepEqual(D.boundaries(v,'jenks'),[1,50,100,180,300,301]);
 assert.deepEqual(D.boundaries(v,'manual','20, 60'),[1,20,60,301]);
 assert.throws(()=>D.boundaries(v,'manual','60,20'));
 assert.deepEqual(D.boundaries([1,1,1,2,2,2,3,3],'quantile'),[1,2,3]);
 const l=D.layer({features:[1,4,9].map(x=>({properties:{x},geometry:{type:'Point'}}))},'Example','Test',0);
 Object.assign(l,{field:'x',mode:'proportional',radius:12});
 assert.deepEqual(D.classify(l).radii,[4,8,12]);
 l.data.features[0].properties.x=-1;assert.throws(()=>D.classify(l));
});
test('spherical area subtracts holes and projection conversion preserves original data',()=>{
 const ring=n=>[[0,0],[0,n],[n,n],[n,0],[0,0]];
 const area=S.area({type:'Polygon',coordinates:[ring(1),ring(.5)]});
 assert.ok(area>9200&&area<9400);
 const data=M.normalizeGeoJSON({type:'Point',coordinates:[2,3]});
 assert.deepEqual(S.convert(data,([x,y])=>[x*2,y*3]).features[0].geometry.coordinates,[4,9]);
 assert.deepEqual(data.features[0].geometry.coordinates,[2,3]);
});
test('GeoPackage decodes binary points with envelope and rejects broken geometry',()=>{
 const b=Buffer.alloc(61);b.write('GP');b[3]=3;b[40]=1;b.writeUInt32LE(1,41);b.writeDoubleLE(7,45);b.writeDoubleLE(9,53);
 assert.deepEqual(S.geometry(b),{type:'Point',coordinates:[7,9]});
 assert.throws(()=>S.geometry(b.slice(0,50)));b[3]=17;assert.equal(S.geometry(b),null);
});
test('paper sizing, vector elements, escaped labels and PDF print dimensions',async()=>{
 const a=O.paper('A4','portrait',300,0,0,10);
 assert.equal(a.px,2480);assert.equal(a.py,3508);
 assert.throws(()=>O.paper('custom','portrait',300,25,210,10));
 const layer=D.layer(M.normalizeGeoJSON({type:'Point',coordinates:[7,9]}),'Test','Example',0);
 const xml=O.svg({measureText:()=>({width:25})},a,c=>R(c,[layer],{title:'One < two & three',height:a.H,background:'#ffffff'}));
 assert.match(xml,/One &lt; two &amp; three/);assert.match(xml,/<clipPath/);assert.match(xml,/<path/);
 const pdf=await O.pdf(Uint8Array.of(1,2),210,297,100,200).text();
 assert.match(pdf,/MediaBox \[0 0 595.276 841.890\]/);
 assert.equal(pdf.indexOf('xref'),Number(pdf.split('startxref\n')[1].split('\n')[0]));
});
const root=path.resolve(__dirname,'../research');
function editor(){
 const html=fs.readFileSync(path.join(root,'map.html'),'utf8'),els={},downloads=[];
 function el(){
  const events={};
  return {value:'',options:[],style:{},classList:{toggle(){}},parentElement:{classList:{toggle(){}}},querySelector:()=>({}),
   addEventListener(e,f){(events[e]??=[]).push(f);},async fire(e='click'){for(const f of events[e]||[])await f({});},
   append(...a){this.options.push(...a);},replaceChildren(...a){this.options=a;this.value=a[0]?.value||'';},setAttribute(){},remove(){},click(){},getContext:()=>ctx};
 }
 const ctx=new Proxy({measureText:s=>({width:String(s).length*11})},{get:(t,k)=>t[k]??(()=>{})});
 for(const match of html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
  const [tag,name,id]=match,element=els[id]=el();
  for(const attr of ['type','min','max','value'])element[attr]=tag.match(new RegExp(' '+attr+'="([^"]*)"'))?.[1]||'';
  if(name==='select')element.value=html.slice(match.index).split('</select>')[0].match(/<option value="([^"]*)"/)?.[1]||'';
 }
 const sandbox={GKMap:M,GKDesign:D,GKRender:R,GKOutput:O,GKSpatial:S,Blob,structuredClone,
  URL:{createObjectURL:b=>downloads.push(b)},setTimeout(){},
  Option:class{constructor(text,value){this.text=text;this.value=value;}},
  document:{getElementById:id=>{assert.ok(els[id],id);return els[id];},body:el(),addEventListener(){},createElement:el}};
 const context=vm.createContext(sandbox);
 for(const file of ['map-tools','map-studio'])vm.runInContext(fs.readFileSync(path.join(root,file+'.js'),'utf8'),context,{filename:file});
 return {els,downloads};
}
test('full editor supports all templates, filter, extraction, undo, redo and a saved project round trip',async()=>{
 const {els:e,downloads}=editor();
 await e['map-sample'].fire();
 for(const layout of ['single','quad','stats','nested','report','relief','compare','satellite','publication','study']){
  e.layout.value=layout;await e.layout.fire('change');
  assert.equal(e['map-export'].disabled,false,layout+' '+e['map-status'].textContent);
 }
 e.query.value='forest';await e.query.fire('input');assert.match(e.counts.textContent,/1 matches/);
 await e.subset.fire();assert.equal(e.layers.options.length,3);
 await e.undo.fire();assert.equal(e.layers.options.length,2);
 await e.redo.fire();assert.equal(e.layers.options.length,3);
 await e['add-text'].fire();await e['save-project'].fire();
 const project=JSON.parse(await downloads[0].text());
 assert.equal(project.notes.length,1);assert.equal(project.layers.length,3);
 await e['map-clear'].fire();e['project-file'].files=[downloads[0]];await e['project-file'].fire('change');
 assert.equal(e.layers.options.length,3,e['map-status'].textContent);
 e.format.value='svg';await e.format.fire('input');await e['map-export'].fire();
 assert.match(await downloads[1].text(),/<svg.*Annotation/s);
});
test('shared panel legends combine identical keys and retain new classes',()=>{
 const layers=['a','b','c','d'].map(panel=>{
  const data=M.normalizeGeoJSON({type:'FeatureCollection',features:['River','Tree',...(panel==='c'?['Urban']:[])].map(v=>({type:'Feature',geometry:{type:'Point',coordinates:[7,8]},properties:{Class:v}}))});
  return Object.assign(D.layer(data,panel,'Test',0),{panel,mode:'categories',field:'Class'});
 });
 const s=O.svg({measureText:()=>({width:70})},O.paper('screen','landscape',300,0,0,0),c=>R(c,layers,{layout:'quad',background:'#fff'}));
 assert.match(s,/A\/B\/D · Class/);assert.match(s,/C · c/);assert.match(s,/Urban/);
});
test('print resolution metadata and JPEG densities agree',async()=>{
 const jpeg=Buffer.alloc(20);jpeg.write('JFIF',6);
 const out=O.density(jpeg,'image/jpeg',600);
 assert.equal(out[13],1);assert.equal(out[14]*256+out[15],600);
 const bytes=new Uint8Array(await O.density(new Uint8Array(33),'image/png',300).arrayBuffer());
 assert.equal(new DataView(bytes.buffer).getUint32(41),11811);
});
test('quality flags count suppressed labels and missing numeric data',()=>{
 const data=M.normalizeGeoJSON({type:'FeatureCollection',features:[1,2,null].map((v,i)=>({type:'Feature',geometry:{type:'Point',coordinates:[7,8]},properties:{v,name:'Point '+i}}))});
 const l=Object.assign(D.layer(data,'Points','Field',0),{mode:'graduated',labels:'name',field:'v'});
 let result;
 O.svg({measureText:()=>({width:35})},O.paper('screen','landscape',300,0,0,0),c=>{result=R(c,[l],{layout:'single',background:'#fff'});});
 assert.equal(result.metrics.missing,1);assert.equal(result.metrics.conflicts,2);
});
test('the free Digital Store sample reopens as an editable study area',async()=>{
 const {els:e}=editor();
 e['project-file'].files=[new Blob([fs.readFileSync(path.join(root,'samples/study-area.project.json'))])];
 await e['project-file'].fire('change');
 assert.equal(e.layout.value,'study',e['map-status'].textContent);
 assert.equal(e.layers.options.length,1);
 assert.equal(e.mode.value,'categories');
});
