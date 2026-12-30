(function(root){
'use strict';
function parse(value){
 const parts=value.split(',').map(v=>v.trim());
 if(parts.length!==4||parts.some(v=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)))throw Error('Enter four decimal coordinates.');
 const [w,s,e,n]=parts.map(Number);
 if(w< -180||e>180||s< -90||n>90||w>=e||s>=n)throw Error('Check the west, south, east and north limits.');
 if(e-w>5||n-s>5)throw Error('Zoom in or choose a smaller area. Maximum size is 5° × 5°.');
 return [w,s,e,n];
}
function corners(a,b){
 return parse([Math.min(a.lng,b.lng),Math.min(a.lat,b.lat),Math.max(a.lng,b.lng),Math.max(a.lat,b.lat)].map(v=>v.toFixed(6)).join(','));
}
function fileBounds([w,s,e,n]){
 if(w===e){w=Math.max(-180,w-.005);e=Math.min(180,e+.005);}
 if(s===n){s=Math.max(-85,s-.005);n=Math.min(85,n+.005);}
 return parse([w,s,e,n].map(v=>v.toFixed(8)).join(','));
}
function dates(mode,year,start,end,today=new Date().toISOString().slice(0,10)){
 if(mode==='year'){
   if(!/^\d{4}$/.test(year)||+year<1981||+year>+today.slice(0,4))throw Error('Choose a year from 1981 through the current year.');
   start=year+'-01-01';end=year===today.slice(0,4)?today:year+'-12-31';
 }
 for(const d of [start,end])if(!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)throw Error('Choose valid start and end dates.');
 if(start>end||end>today||Date.parse(end)-Date.parse(start)>365*86400000)throw Error('Choose up to 366 days in chronological order, ending no later than today.');
 return {start,end};
}
if(typeof module==='object'){module.exports={parse,corners,dates,fileBounds};return;}
root.GKAoi={parse,corners,dates,fileBounds};
const $=id=>document.getElementById(id);
const field=$('bbox')||$('box'),host=$('aoi-map'),note=$('aoi-note'),L=root.L;
if(!host)return;
const years=$('whole-year');
if(years){
 const from=$('start-date')||$('start'),to=$('end-date')||$('end');
 for(let y=new Date().getUTCFullYear();y>=1981;y--)years.add(new Option(y,y));
 years.onchange=()=>{
  if(!years.value)return;
  const period=dates('year',years.value);
  from.value=period.start;to.value=period.end;
  years.dispatchEvent(new Event('input',{bubbles:true}));
 };
 for(const el of [from,to,$('imagery-example')])if(el)el.addEventListener(el.tagName==='BUTTON'?'click':'input',()=>{years.value='';});
}
let overlay,upload=0,drawLayer;
field.addEventListener('input',()=>{
 upload++;overlay?.remove();overlay=null;$('aoi-file').value='';
});
$('aoi-file').onchange=async e=>{
 const id=++upload,files=Array.from(e.target.files);
 if(!files.length)return;
 note.textContent='Reading layer…';
 try{
  const layer=root.GKMap.normalizeGeoJSON(await root.GKVector.read(files));
  if(id!==upload)return;
  const bounds=fileBounds(layer.bounds);
  field.value=bounds.map(v=>v.toFixed(8)).join(', ');
  field.dispatchEvent(new Event('input',{bubbles:true}));
  if(drawLayer)drawLayer(layer);
  note.textContent=files[0].name+' · Using rectangular bounds'+(L?' (blue). Original geometry in orange.':'.');
 }catch(err){if(id===upload){note.textContent=err.message+' Previous selection retained.';e.target.value='';}}
};
if(!L){host.hidden=true;$('aoi-actions').hidden=true;note.textContent='Basemap unavailable. Enter coordinates manually.';return;}
const map=L.map(host,{maxBounds:[[-85,-180],[85,180]],minZoom:2,scrollWheelZoom:false,worldCopyJump:false}).setView([9.08,7.4],9);
let resultLayer;
root.GKAoi.showResult=(url,bounds)=>{
 resultLayer?.remove();resultLayer=null;
 if(!url)return;
 const [w,s,e,n]=bounds;
 const area=[[s,w],[n,e]];
 resultLayer=L.imageOverlay(url,area,{interactive:false,opacity:.88}).addTo(map);
 map.fitBounds(area,{padding:[15,15],maxZoom:17,animate:false});
};
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{referrerPolicy:"strict-origin-when-cross-origin",noWrap:true,maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
tiles.on('tileerror',()=>{$('aoi-error').textContent='Some map tiles could not load. You can still enter coordinates.';});
let first,marker,rect,active=false,internal=false;
const style={color:'#004b91',fillColor:'#1788f2',weight:3,fillOpacity:.16,interactive:false};
function stop(){
 first=null;active=false;if(marker)marker.remove();marker=null;
 host.classList.remove('picking');$('pick').textContent='Select area';$('pick').setAttribute('aria-pressed','false');
}
function sync(fit){
 stop();if(rect)rect.remove();rect=null;
 if(!field.value.trim()){note.textContent='Pan or zoom, then select two opposite corners.';return;}
 try{
   const [w,s,e,n]=parse(field.value);
   if(s< -85||n>85)throw Error('Outside the basemap latitude range. Use manual coordinates.');
   rect=L.rectangle([[s,w],[n,e]],style).addTo(map);
   if(fit)map.fitBounds(rect.getBounds(),{padding:[18,18],maxZoom:18,animate:false});
   note.textContent='Selected area · '+(e-w).toFixed(4)+'° wide × '+(n-s).toFixed(4)+'° high';
 }catch(error){note.textContent=error.message;}
}
drawLayer=layer=>{
 sync(true);
 overlay=L.geoJSON(layer,{interactive:false,style:{color:'#c34b00',weight:2,fillOpacity:.1},pointToLayer:(_,p)=>L.circleMarker(p,{radius:4,color:'#c34b00',interactive:false})}).addTo(map);
};
function select(a,b){
 try{
   const bounds=corners(a,b);
   field.value=bounds.join(', ');internal=true;
   field.dispatchEvent(new Event('input',{bubbles:true}));internal=false;sync(false);
 }catch(error){sync(false);note.textContent=error.message+' Previous selection retained.';}
}
$('pick').onclick=()=>{
 if(active){sync(false);return;}
 active=true;host.classList.add('picking');$('pick').textContent='Cancel selection';$('pick').setAttribute('aria-pressed','true');note.textContent='Tap the first corner of your area.';
};
map.on('click',e=>{
 if(!active)return;
 if(!first){first=e.latlng;marker=L.circleMarker(first,{...style,radius:6,fillOpacity:1}).addTo(map);note.textContent='Tap the opposite corner to complete the selection.';}
 else select(first,e.latlng);
});
$('extent').onclick=()=>{const b=map.getBounds();select(b.getSouthWest(),b.getNorthEast());};
$('fit-area').onclick=()=>sync(true);
$('aoi-clear').onclick=()=>{field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));};
field.addEventListener('input',()=>{if(!internal)sync(false);});
field.addEventListener('change',()=>sync(true));
$('imagery-example')?.addEventListener('click',()=>{field.dispatchEvent(new Event('input',{bubbles:true}));sync(true);});
host.addEventListener('keydown',e=>{if(e.key==='Escape')sync(false);});
if(root.ResizeObserver)new ResizeObserver(()=>{map.invalidateSize({pan:false});}).observe(host);
sync(true);
})(globalThis);
