(function(root){
'use strict';
const M=typeof module==='object'?require('./map-core.js'):root.GKMap;
const palettes={
 coast:['#186783','#29a182','#eab35b','#bc6046','#72629c','#6289ae','#aa466d','#7e9752'],
 blues:['#deeff7','#b7d8ef','#79b3d5','#3889b7','#124872','#397490','#264567','#091c38'],
 land:['#3f895c','#d8ac5f','#5495c1','#b95943','#a692c5','#99b85d','#96597c','#7e8e9e']
};
function groups(files){
 const batches=new Map();
 for(const f of files){
  const m=f.name.match(/^(.+)\.(shp|shx|prj|dbf|cpg)$/i);
  const key=m?m[1].toLowerCase():f;
  if(!batches.has(key))batches.set(key,[]);
  batches.get(key).push(f);
 }
 return [...batches.values()];
}
function layer(data,name,source,index){
 return {data,name,source,visible:true,legend:true,panel:'both',field:'',mode:'single',palette:'coast',
  colour:palettes.coast[index%8],outline:'#23435a',opacity:data.image?100:58,width:2,dash:'solid',radius:8,
  labels:'',font:23,ink:'#132b40',legendText:'',edits:new Map()};
}
function attributes(l){
 return [...new Set(l.data.features.flatMap(f=>Object.keys(f.properties)))].filter(Boolean).sort();
}
function classify(l){
 if(l.data.image){
  const entries=M.rasterLegend(l.legendText);
  return {entries:entries.length?entries:[{label:l.name,color:'#adbfcb',kind:'image'}]};
 }
 const features=l.data.features;
 const values=features.map(f=>f.properties[l.field]);
 let entries=[],indexes=features.map(()=>0);
 if(l.mode==='categories'&&l.field){
  const keys=[...new Set(values.map(v=>v===undefined?'(missing)':String(v)))];
  if(keys.length>8)throw Error('Select a category with eight or fewer values, or use graduated colours for numbers.');
  entries=keys.map((label,i)=>({label,color:palettes[l.palette][i]}));
  indexes=values.map(v=>keys.indexOf(v===undefined?'(missing)':String(v)));
 }else if(l.mode==='graduated'&&l.field){
  const nums=values.map(v=>typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):NaN);
  const ok=nums.filter(Number.isFinite);
  if(!ok.length)throw Error('Choose a numeric field for graduated colours.');
  const lo=Math.min(...ok),hi=Math.max(...ok),n=hi===lo?1:5;
  if(!Number.isFinite(hi-lo))throw Error('Numeric range too wide.');
  const breaks=Array.from({length:n+1},(_,i)=>i===n?hi:lo+(hi-lo)*(i/n));
  const fmt=v=>String(Number(v.toPrecision(7)));
  entries=breaks.slice(0,n).map((a,i)=>({label:n===1?fmt(a):fmt(a)+(i===n-1?' – ':' – <')+fmt(breaks[i+1]),color:palettes[l.palette][i]}));
  if(ok.length<nums.length)entries.push({label:'No data',color:'#b3b9c0'});
  indexes=nums.map(v=>!Number.isFinite(v)?n:breaks.slice(1,-1).filter(b=>v>=b).length);
 }else entries=[{label:l.name,color:l.colour}];
 const kinds=new Set(features.map(f=>f.geometry.type.replace('Multi','')));
 const kind=kinds.size===1?[...kinds][0]:'Polygon';
 return {entries:entries.map((e,i)=>({...e,kind,...l.edits.get(i)})),indexes};
}
// Pick an interior horizontal chord, excluding holes and favouring the larger component.
function anchor(geometry){
 const a=geometry.coordinates;
 if(geometry.type.includes('Point'))return geometry.type==='Point'?a:a[0];
 if(geometry.type.includes('Line')){
  const seq=geometry.type==='LineString'?a:a.reduce((x,y)=>x.length>=y.length?x:y);
  const i=Math.floor(seq.length/2);
  return seq[i].map((v,k)=>(v+seq[i-1][k])/2);
 }
 let best=null,score=0;
 for(const rings of geometry.type==='Polygon'?[a]:a){
  let lo=Infinity,hi=-Infinity;
  for(const [,y] of rings[0]){lo=Math.min(lo,y);hi=Math.max(hi,y);}
  for(const f of [.5,.35,.65,.2,.8]){
   const y=lo+f*(hi-lo),xs=[];
   for(const ring of rings)for(let i=1;i<ring.length;i++){
    const [x1,y1]=ring[i-1],[x2,y2]=ring[i];
    if((y1>y)!==(y2>y))xs.push(x1+(y-y1)*(x2-x1)/(y2-y1));
   }
   xs.sort((x,y)=>x-y);
   for(let i=1;i<xs.length;i+=2){
    const weight=(xs[i]-xs[i-1])*(hi-lo)*(1-Math.abs(.5-f));
    if(weight>score){score=weight;best=[(xs[i]+xs[i-1])/2,y];}
   }
  }
 }
 return best;
}
async function atlas(encoded){
 const stream=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));
 const parts=JSON.parse(await new Response(stream).text());
 const places=parts.pop();
 return {places,groups:parts.map(group=>group.map(coords=>{
  let x=0,y=0,w=180,s=90,e=-180,n=-90;
  for(let i=0;i<coords.length;i+=2){
   x+=coords[i];y+=coords[i+1];coords[i]=x/100;coords[i+1]=y/100;
   w=Math.min(w,x/100);e=Math.max(e,x/100);s=Math.min(s,y/100);n=Math.max(n,y/100);
  }
  return {coords,w,s,e,n};
 }))};
}
function earth(bounds,start,end,style){
 if(!M.validBounds(bounds))throw Error('Choose a layer or extent with non-zero width and height.');
 const date=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
 if(!date(start)||!date(end)||start<'2017-03-28'||start>end||end>new Date().toISOString().slice(0,10))throw Error('Choose valid dates from 28 March 2017 through today.');
 const bands=style==='infrared'?'B8,B4,B3':'B4,B3,B2';
 return `// GeoKloud Map Studio | Copernicus Sentinel-2 display composite
// Inspect cloud masking and coverage. Start the export from Tasks.
var area = ee.Geometry.Rectangle(${JSON.stringify(bounds)}, null, false);
var scenes = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(area).filterDate('${start}', ee.Date('${end}').advance(1, 'day'));
Map.centerObject(area);
scenes.size().evaluate(function(count, error) {
  if (error || !count) { print(error || 'No scenes. Adjust your dates.'); return; }
  var bands = '${bands}'.split(',');
  var composite = scenes.map(function(scene) {
    var scl = scene.select('SCL');
    var valid = scl.eq(4).or(scl.eq(5)).or(scl.eq(6));
    return scene.select(bands).updateMask(valid);
  }).median().clip(area);
  var rgb = composite.visualize({bands: bands, min: 0, max: 3500, gamma: 1.15});
  Map.addLayer(rgb, {}, 'Review RGB coverage');
  Export.image.toDrive({image: rgb, description: 'GeoKloud_S2_${start.replaceAll('-','')}',
    region: area, crs: 'EPSG:4326', dimensions: 2400, fileFormat: 'GeoTIFF', maxPixels: 6000000});
});`;
}
const api={groups,layer,attributes,classify,anchor,atlas,earth,palettes};
if(typeof module==='object')module.exports=api;else root.GKDesign=api;
})(globalThis);
