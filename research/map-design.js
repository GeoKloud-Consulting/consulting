(function(root){
'use strict';
const M=typeof module==='object'?require('./map-core.js'):root.GKMap;
const palettes={
 safe:['#0072b2','#e69f00','#009e73','#cc79a7','#56b4e9','#d55e00','#f0e442','#222222'],
 grey:['#f4f4f4','#d0d0d0','#aeaeae','#858585','#626262','#474747','#292929','#111111'],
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
  method:'equal',cuts:'',reverse:'no',pattern:'plain',marker:'circle',family:'Arial',rotation:0,halo:5,dx:0,dy:0,offsets:{},labels:'',font:23,ink:'#132b40',legendText:'',edits:new Map()};
}
function attributes(l){
 return [...new Set(l.data.features.flatMap(f=>Object.keys(f.properties)))].filter(Boolean).sort();
}
// Weighted Fisher–Jenks using monotone divide-and-conquer over sorted unique values.
function boundaries(values,method,cuts){
 const sorted=values.slice().sort((a,b)=>a-b),lo=sorted[0],hi=sorted.at(-1);
 if(!Number.isFinite(hi-lo))throw Error('Numeric range too wide.');
 if(lo===hi)return [lo,hi];
 if(method==='manual'){
  const mid=cuts.split(',').map(v=>v.trim()?Number(v):NaN);
  if(mid.length>7||mid.some((x,i)=>!Number.isFinite(x)||x<=(i?mid[i-1]:lo)||x>=hi))throw Error('Enter 1–7 increasing breaks inside '+lo+' to '+hi+', separated by commas.');
  return [lo,...mid,hi];
 }
 if(method==='quantile'){
  const mid=Array.from({length:4},(_,i)=>sorted[Math.floor((i+1)*sorted.length/5)]);
  return [...new Set([lo,...mid.filter(x=>x<hi),hi])];
 }
 if(method!=='jenks')return Array.from({length:6},(_,i)=>i===5?hi:lo+(hi-lo)*i/5);
 const a=[],count=[0],sum=[0],sq=[0];
 for(const v of sorted){
  if(a.at(-1)!==v){a.push(v);for(const ar of [count,sum,sq])ar.push(ar.at(-1));}
  const j=a.length,x=(v-lo)/(hi-lo);count[j]++;sum[j]+=x;sq[j]+=x*x;
 }
 const n=a.length,k=Math.min(5,n),back=[];
 let prev=Array(n+1).fill(Infinity);prev[0]=0;
 for(let c=1;c<=k;c++){
  const next=Array(n+1).fill(Infinity),arg=[];
  function solve(left,right,start,end){
   if(left>right)return;
   const j=(left+right)>>1;
   for(let i=start;i<=Math.min(end,j-1);i++){
    const loss=prev[i]+sq[j]-sq[i]-(sum[j]-sum[i])**2/(count[j]-count[i]);
    if(loss<next[j]){next[j]=loss;arg[j]=i;}
   }
   solve(left,j-1,start,arg[j]);solve(j+1,right,arg[j],end);
  }
  solve(c,n,c-1,n-1);prev=next;back.push(arg);
 }
 const out=[hi];
 for(let c=k-1,j=n;c>0;c--){j=back[c][j];out.unshift(a[j]);}
 return [lo,...out];
}
function classify(l){
 if(l.data.image){
  const entries=M.rasterLegend(l.legendText);
  return {entries:entries.length?entries:[{label:l.name,color:'#adbfcb',kind:'image'}]};
 }
 const features=l.data.features;
 const values=features.map(f=>f.properties[l.field]);
 const ramp=palettes[l.palette]||palettes.coast;
 let entries=[],indexes=features.map(()=>0);
 if(l.mode==='categories'&&l.field){
  const keys=[...new Set(values.map(v=>v===undefined?'(missing)':String(v)))];
  if(keys.length>8)throw Error('Select a category with eight or fewer values, or use graduated colours for numbers.');
  entries=keys.map((label,i)=>({label,color:ramp[i]}));
  indexes=values.map(v=>keys.indexOf(v===undefined?'(missing)':String(v)));
 }else if(['graduated','proportional'].includes(l.mode)&&l.field){
  const nums=values.map(v=>typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):NaN);
  const ok=nums.filter(Number.isFinite);
  if(!ok.length)throw Error('Choose a numeric field for graduated colours.');
  if(l.mode==='proportional'&&(ok.some(n=>n<0)||features.some(f=>!f.geometry.type.includes('Point'))))throw Error('Proportional symbols require points with non-negative values.');
  const breaks=boundaries(ok,l.method,l.cuts),n=breaks.length-1;
  const fmt=v=>String(Number(v.toPrecision(7)));
  entries=breaks.slice(0,n).map((a,i)=>({label:n===1?fmt(a):fmt(a)+(i===n-1?' – ':' – <')+fmt(breaks[i+1]),color:ramp[Math.round(i*7/Math.max(1,n-1))]}));
  if(ok.length<nums.length)entries.push({label:'No data',color:'#b3b9c0',missing:true});
  indexes=nums.map(v=>!Number.isFinite(v)?n:breaks.slice(1,-1).filter(b=>v>=b).length);
 }else entries=[{label:l.name,color:l.colour}];
 const kinds=new Set(features.map(f=>f.geometry.type.replace('Multi','')));
 const kind=kinds.size===1?[...kinds][0]:'Polygon';
 const colours=entries.map(e=>e.color);
 const classes=entries.length-(entries.at(-1).missing?1:0);
 if(l.reverse==='yes')colours.splice(0,classes,...colours.slice(0,classes).reverse());
 let radii;
 if(l.mode==='proportional'){
  const size=v=>typeof v==='boolean'||!Number.isFinite(Number(v))?0:Number(v);
  const max=Math.max(0,...values.map(size));
  radii=values.map(v=>size(v)>0?l.radius*Math.sqrt(size(v)/max):0);
  const sizes=entries.map(()=>0);
  indexes.forEach((j,i)=>sizes[j]=Math.max(sizes[j],radii[i]));
  entries.forEach((e,i)=>e.radius=sizes[i]);
 }
 return {entries:entries.map((e,i)=>({...e,color:colours[i],kind,...l.edits.get(i)})),indexes,radii};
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
const api={boundaries,groups,layer,attributes,classify,anchor,atlas,earth,palettes};
if(typeof module==='object')module.exports=api;else root.GKDesign=api;
})(globalThis);
