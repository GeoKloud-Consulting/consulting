(function(root){
'use strict';

const feature=(geometry,properties)=>({type:'Feature',geometry,properties});
function decimal(v){
 if(!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v))throw Error('Expected decimal coordinates in WGS84.');
 return Number(v);
}
function csv(text,limit=500){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(quoted){
   if(c!=='"')field+=c;
   else if(text[i+1]==='"'){field+='"';i++;}
   else{quoted=false;closed=true;}
  }else if(c===','||c==='\n'||c==='\r'){
   row.push(field.trim());field='';closed=false;
   if(row.length>256)throw Error('Too many CSV columns.');
   if(c!==','){
    if(row.length>1||row[0])rows.push(row);
    row=[];if(rows.length>limit+1)throw Error('Split the CSV into layers of at most '+limit.toLocaleString('en-US')+' points each.');
   }
  }else if(c==='"'&&!field&&!closed)quoted=true;
  else if(c==='"'||closed&&!/\s/.test(c))throw Error('Check CSV quotation marks.');
  else field+=c;
 }
 if(quoted)throw Error('Unclosed CSV quote.');
 const headers=rows.shift()||[],names=headers.map(v=>v.toLowerCase());
 const x=names.findIndex(k=>['lon','lng','long','longitude','x'].includes(k));
 const y=names.findIndex(k=>['lat','latitude','y'].includes(k));
 if(x<0||y<0||names.includes('')||new Set(names).size!==names.length)throw Error('Use unique CSV headers including longitude and latitude.');
 return {type:'FeatureCollection',features:rows.map((values,i)=>{
  try{
   if(values.length!==headers.length)throw Error();
   return feature({type:'Point',coordinates:[decimal(values[x]),decimal(values[y])]},Object.fromEntries(headers.map((h,j)=>[h,values[j]])));
  }catch{throw Error('Check coordinates and column count in CSV record '+(i+1)+'.');}
 })};
}
function kml(text){
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('KML document types and entities are unsupported.');
 const xml=new DOMParser().parseFromString(text,'application/xml');
 const find=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag));
 if(find(xml,'parsererror').length||xml.documentElement.localName!=='kml')throw Error('Invalid KML document.');
 function coords(el){
  const raw=find(el,'coordinates')[0]?.textContent.trim();
  if(!raw)throw Error('Missing KML coordinates.');
  return raw.split(/\s+/).map(p=>p.split(',').slice(0,2).map(decimal));
 }
 const features=[];
 for(const mark of find(xml,'Placemark')){
  const props=Object.create(null);
  props.name=find(mark,'name')[0]?.textContent.trim()||'';
  for(const item of [...find(mark,'Data'),...find(mark,'SimpleData')]){
   const key=item.getAttribute('name');
   if(key)props[key]=(find(item,'value')[0]||item).textContent.trim();
  }
  for(const el of find(mark,'*')){
   const type=el.localName;
   if(!['Point','LineString','Polygon'].includes(type))continue;
   const coordinates=type==='Polygon'?[...find(el,'outerBoundaryIs'),...find(el,'innerBoundaryIs')].map(coords):type==='Point'?coords(el)[0]:coords(el);
   features.push(feature({type,coordinates},props));
  }
 }
 if(!features.length)throw Error('No KML points, lines or polygons found.');
 return {type:'FeatureCollection',features};
}
async function shape(entries){
 const parts=Object.create(null);let stem;
 for(const [name,bytes] of entries){
  const match=name.toLowerCase().match(/^(.+)\.(shp|prj|dbf|cpg|shx)$/);
  if(!match||name.startsWith('__MACOSX/'))continue;
  if(stem&&stem!==match[1]||parts[match[2]])throw Error('Select one Shapefile with matching filenames.');
  stem=match[1];parts[match[2]]=bytes;
 }
 if(!parts.shp)throw Error('Include the .shp geometry file.');
 const {default:shp}=await import('https://cdn.jsdelivr.net/npm/shpjs@6.2.0/dist/shp.esm.js');
 return shp(parts);
}
async function read(files,studio=false){
 const mb=studio?16:4,limit=mb*1024*1024;
 const list=Array.from(files),file=list[0];
 if(!file||list.reduce((n,f)=>n+f.size,0)>limit)throw Error('Choose up to '+mb+' MB of spatial data.');
 const ext=file.name.toLowerCase().split('.').pop();
 if(list.every(f=>/\.(shp|dbf|prj|shx|cpg)$/i.test(f.name)))return shape(await Promise.all(list.map(async f=>[f.name,await f.arrayBuffer()])));
 if(list.length!==1)throw Error('Choose one layer at a time.');
 if(ext==='zip'){
  const {unzipSync}=await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js');
  let total=0;
  const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:item=>{
   if(!/\.(shp|dbf|prj|shx|cpg)$/i.test(item.name))return false;
   total+=item.originalSize;
   if(total>limit)throw Error('Extracted Shapefile exceeds '+mb+' MB.');
   return true;
  }});
  return shape(Object.entries(entries));
 }
 const text=(await file.text()).replace(/^\uFEFF/,'');
 if(ext==='csv')return csv(text,studio?10000:500);
 if(ext==='kml')return kml(text);
 if(['json','geojson'].includes(ext))return JSON.parse(text);
 throw Error('Choose GeoJSON, KML, CSV or a Shapefile.');
}
if(typeof module==='object')module.exports={read,csv,kml};else root.GKVector={read};
})(globalThis);
