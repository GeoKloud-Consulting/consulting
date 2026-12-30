// A bounded, browser-side Sentinel-2 scene classification screen.
(function(root){
'use strict';
const day=86400000,rad=Math.PI/180,R=6371.0088;
const iso=t=>new Date(t).toISOString().slice(0,10);
function windows(start,end){
 const a=Date.parse(start),days=(Date.parse(end)-a)/day+1;
 const count=Math.min(6,Math.ceil(days/31));
 const span=(i,j)=>({start:iso(a+i*day),end:iso(a+(j-1)*day)});
 return [span(-60,-30),span(-30,0),...Array.from({length:count},(_,i)=>
  span(Math.floor(i*days/count),Math.floor((i+1)*days/count)))];
}
// Regular WGS84 samples weighted by the spherical area of each latitude strip.
function grid([w,s,e,n],limit=300){
 const width=Math.max(1,Math.min(limit,Math.ceil((e-w)*rad*R*Math.cos((s+n)*rad/2)/.02)));
 const height=Math.max(1,Math.min(limit,Math.ceil((n-s)*rad*R/.02)));
 const dx=(e-w)/width,dy=(n-s)/height;
 const weights=[],points=[];
 for(let y=0;y<height;y++){
  const top=n-y*dy;
  const weight=R*R*dx*rad*(Math.sin(top*rad)-Math.sin((top-dy)*rad));
  for(let x=0;x<width;x++){
   points.push([w+(x+.5)*dx,top-dy/2]);
   weights.push(weight);
  }
 }
 return {width,height,points,weights,spacing:1000*R*rad*Math.min(dx*Math.cos(Math.max(Math.abs(s),Math.abs(n))*rad),dy),total:weights.reduce((a,b)=>a+b,0)};
}
const clear=value=>value===4||value===5||value===6;
function compare(g,first,second,event){
 let valid=0,added=0,existing=0,count=0;
 const mask=new Uint8Array(g.points.length);
 for(let i=0;i<mask.length;i++){
  if(!clear(first[i])||!clear(second[i])||!clear(event[i]))continue;
  valid+=g.weights[i];count++;
  mask[i]=1;
  if(event[i]!==6)continue;
  if(first[i]===6||second[i]===6){existing+=g.weights[i];mask[i]=2;}
  else{added+=g.weights[i];mask[i]=3;}
 }
 const coverage=Math.min(1,valid/g.total);
 const usable=coverage>=.2&&count>=25;
 return {coverage,valid,mask,count,added:usable?added:null,existing:usable?existing:null};
}
function candidates(features,period,core){
 const items=[];
 for(const f of features){
  const stamp=f?.properties?.datetime?.slice(0,10),cloud=f?.properties?.['eo:cloud_cover'];
  if(f?.collection!=='sentinel-2-l2a'||!stamp||stamp<period.start||stamp>period.end||
     !Number.isFinite(cloud)||cloud<0||cloud>85||!Array.isArray(f.bbox)||f.bbox.length!==4||
     !f.bbox.every(Number.isFinite)||!/^S2[A-Z0-9_-]+$/i.test(f.id))continue;
  const asset=core.extractSceneAssets(f,f.collection).find(a=>a.key==='scl'&&a.access==='public'&&a.format==='GeoTIFF');
  if(asset&&(!asset.bytes||asset.bytes<=12000000))items.push({id:f.id,stamp,cloud,bbox:f.bbox,url:asset.href});
 }
 return items.sort((a,b)=>a.cloud-b.cloud);
}
async function catalogue(bbox,period,signal){
 const core=root.GKResearch;
 const url=new URL(core.buildImageryQuery({bbox:bbox.join(','),collection:'sentinel-2-l2a',...period,cloud:85}).url);
 url.searchParams.set('limit','100');
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),credentials:'omit'});
 if(!response.ok)throw Error('Earth Search could not supply the scene catalogue. Retry or download the Earth Engine script.');
 const data=await response.json();
 if(!Array.isArray(data.features))throw Error('Invalid response from Earth Search.');
 return candidates(data.features,period,core);
}
function indices(points,bbox,values){
 const [w,s,e,n]=bbox,ids=[];
 for(let i=0;i<points.length;i++){
  const [x,y]=points[i];
  if(!values[i]&&x>=w&&x<=e&&y>=s&&y<=n)ids.push(i);
 }
 return ids;
}
async function sample(scene,ids,g,values,signal,budget){
 // Large study areas use the categorical COG overview. Read its prefix only
 // when grid spacing is at least 160 m. Fall back to the original for small areas.
 const preview=g.spacing>=160;
 async function read(partial){
  const response=await fetch(scene.url,{signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
   credentials:'omit',redirect:'error',headers:partial?{Range:'bytes=0-524287'}:{}});
  if(!response.ok||Number(response.headers.get('content-length'))>12000000)throw Error('Classification tile unavailable.');
  const bytes=await response.arrayBuffer();
  budget.left-=bytes.byteLength;
  if(bytes.byteLength>12000000)throw Error('Tile too large.');
  const tif=await root.GeoTIFF.fromArrayBuffer(bytes),native=await tif.getImage();
  if(native.getWidth()*native.getHeight()>32000000||native.getSamplesPerPixel()!==1)throw Error('Unexpected classification dimensions.');
  const r=root.GKRaster.grid(native);
  if(preview){
   const levels=await tif.getImageCount();
   for(let index=1;index<Math.min(5,levels);index++){
    const image=await tif.getImage(index),fd=image.getFileDirectory();
    const scale=(r.right-r.left)/image.getWidth();
    if(scale>g.spacing||!fd.TileOffsets||!fd.TileByteCounts)continue;
    if(fd.TileOffsets.every((offset,i)=>offset+fd.TileByteCounts[i]<=bytes.byteLength))return {image,r};
   }
  }
  if(response.status===206)throw Error('Incomplete overview.');
  return {image:native,r};
 }
 let tile;
 try{tile=await read(preview);}
 catch(error){
  signal.throwIfAborted();
  if(!preview||budget.left<=0)throw error;
  tile=await read(false);
 }
 const {image,r}=tile,width=image.getWidth(),height=image.getHeight();
 scene.scale=Math.round((r.right-r.left)/width);
 const crs=root.GKRaster.projection(r.epsg,root.proj4);
 let left=width,top=height,right=0,bottom=0;
 const cells=[];
 for(const i of ids){
  const [x,y]=crs.forward(g.points[i]);
  const col=Math.floor((x-r.left)*width/(r.right-r.left)),row=Math.floor((r.top-y)*height/(r.top-r.bottom));
  if(!(col>=0&&col<width&&row>=0&&row<height))continue;
  left=Math.min(left,col);top=Math.min(top,row);right=Math.max(right,col+1);bottom=Math.max(bottom,row+1);
  cells.push([i,col,row]);
 }
 if(!cells.length)return 0;
 const pixels=await image.readRasters({window:[left,top,right,bottom],samples:[0],interleave:true});
 let used=0;
 for(const [i,col,row] of cells){
  const value=pixels[(row-top)*(right-left)+col-left];
  if(clear(value)){values[i]=value;used++;}
 }
 return used;
}
// One observation per point per interval. Overlapping tiles never add area twice.
async function mosaic(g,items,signal,budget,read=sample){
 const values=new Uint8Array(g.points.length),sources=[];
 const remaining=items.slice(),misses=new Map();
 let failures=0;
 for(let pass=0;pass<10&&remaining.length&&budget.left>0;pass++){
  signal.throwIfAborted();
  let best=-1,score=0;
  for(let j=0;j<remaining.length;j++){
   const item=remaining[j],[w,s,e,n]=item.bbox;
   let hits=0;
   for(let i=0;i<values.length;i+=Math.max(1,Math.floor(values.length/2000))){
    const [x,y]=g.points[i];
    if(!values[i]&&x>=w&&x<=e&&y>=s&&y<=n)hits++;
   }
   const rank=hits*(1-item.cloud/100);
   if(rank>score){score=rank;best=j;}
  }
  if(best<0)break;
  const [item]=remaining.splice(best,1);
  const ids=indices(g.points,item.bbox,values);
  try{
   const used=await read(item,ids,g,values,signal,budget);
   if(used)sources.push(item);
   if(!used||used<ids.length*.05){
    // Avoid repeatedly reading the same tile when its footprint misses the area.
    const tile=item.id.split('_')[1];
    misses.set(tile,(misses.get(tile)||0)+1);
    if(tile&&misses.get(tile)>=2)for(let k=remaining.length-1;k>=0;k--)if(remaining[k].id.split('_')[1]===tile)remaining.splice(k,1);
   }
  }catch(error){
   signal.throwIfAborted();failures++;
   if(failures>=3)break;
  }
  if(values.filter(Boolean).length>=values.length*.98)break;
 }
 return {values,sources,failures};
}
async function analyse({bbox,start,end},signal,progress){
 if(start<'2017-06-01'||bbox[1]<-80||bbox[3]>84)throw Error('Use Sentinel-2 coverage from June 2017 between 80° S and 84° N.');
 const g=grid(bbox),periods=windows(start,end),budget={left:120000000};
 if(g.points.length<25)throw Error('Enlarge the rectangle to include at least 25 samples.');
 await Promise.all([root.GKRaster.library('GeoTIFF','https://cdn.jsdelivr.net/npm/geotiff@2.1.3/dist-browser/geotiff.js'),
  root.GKRaster.library('proj4','https://cdn.jsdelivr.net/npm/proj4@2.12.1/dist/proj4.js')]);
 const rows=[],sources=[];
 let failures=0;
 async function observe(period){
  signal.throwIfAborted();
  if(budget.left<=0)return {values:new Uint8Array(g.points.length),sources:[],failures:0};
  const items=await catalogue(bbox,period,signal);
  return mosaic(g,items,signal,budget);
 }
 progress('Checking two baseline periods · '+periods[0].start+' – '+periods[1].end);
 const baseline=await Promise.all(periods.slice(0,2).map(observe));
 for(const [i,part] of baseline.entries()){
  if(!part.sources.length)throw Error(part.failures?'Baseline tiles could not be read. Retry or use the Earth Engine script.':'No clear baseline for '+periods[i].start+' – '+periods[i].end+'. Change the start date or check radar imagery.');
  sources.push(...part.sources);
  failures+=part.failures;
 }
 // Two windows at a time to bound memory use even for a full year.
 for(let i=2;i<periods.length;i+=2){
  signal.throwIfAborted();
  const batch=periods.slice(i,i+2);
  const previous=rows.at(-1);
  progress('Comparing water · '+batch[0].start+' – '+batch.at(-1).end+
    (previous&&previous.added!==null?' · Previous interval: '+previous.added.toFixed(2)+' km² candidate water':''));
  const results=await Promise.allSettled(batch.map(observe));
  signal.throwIfAborted();
  for(const [j,item] of results.entries()){
   const part=item.status==='fulfilled'?item.value:{values:new Uint8Array(g.points.length),sources:[],failures:1};
   failures+=part.failures;
   sources.push(...part.sources);
   rows.push({...batch[j],...compare(g,baseline[0].values,baseline[1].values,part.values),sources:part.sources});
  }
 }
 return {bbox,g,rows,sources,failures,limited:budget.left<=0,baselineStart:periods[0].start,baselineEnd:periods[1].end};
}
const api={grid,windows,compare,candidates,mosaic,analyse};
if(typeof module==='object')module.exports=api;else root.GKFlood=api;
})(globalThis);
