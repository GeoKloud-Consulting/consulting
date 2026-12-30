(function(){
'use strict';
const M=globalThis.GKMap,D=globalThis.GKDesign,$=id=>document.getElementById(id);
const canvas=$('map-canvas'),ctx=canvas.getContext('2d'),layers=[];
const value=id=>$(id).value.trim(),on=(id,event,handler)=>$(id).addEventListener(event,handler);
let tools=null;
let current=null,serial=0,view=null,atlas=null,vectorVersion=0,rasterVersion=0;
function status(message,error=false){
 $('map-status').textContent=message;$('map-status').classList.toggle('error',error);
}
function download(blob,name){
 if(!blob){status('Unable to export this file.',true);return;}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function draw(){
 view=null;$('map-export').disabled=true;
 const options={};
 for(const key of ['layout','focus','a','b','legend','base'])options[key]=value(key);
 for(const key of ['title','source','background'])options[key]=value('map-'+key);
 options.grid=$('map-grid').checked;options.places=$('places').checked;
 const multi=['study','nested','quad','compare','satellite','stats'].includes(options.layout);
 $('caption-options').hidden=!multi;
 options.publication=options.layout==='publication'||(multi&&$('caption-only').checked);
 $('title-controls').hidden=options.publication;
 $('caption-hint').hidden=!options.publication;
 $('compare-options').hidden=!['compare','quad','satellite'].includes(options.layout);
 $('map-background').disabled=options.base!=='none'&&!!atlas;
 try{
  if(tools)tools.prepare(options);
  view=globalThis.GKRender(ctx,layers,options,atlas);
  tools?.after(view);
  if(!view){
   $('map-info').textContent='No visible layers.';
   status(layers.length?'Show a layer to preview the map.':'Add layers or load the sample to start.');
   return;
  }
  $('map-info').textContent=layers.filter(l=>l.visible).length+' visible · '+view.features+' vector feature(s)'+(view.scenes?' · Catalogue bounding boxes':'');
  if(options.base&&options.base!=='none'&&!atlas){status('Basemap unavailable. Choose a plain background or wait for the atlas to load.');return;}
  $('map-export').disabled=false;
  status('Review the legend, scale and source credit before export.');
 }catch(error){
  if(tools){canvas.width=1800;canvas.height=1200;tools.after(null);}
  ctx.fillStyle='#eef5fa';ctx.fillRect(0,0,1800,1200);
  ctx.fillStyle='#173b59';ctx.font='30px Arial';ctx.fillText(error.message,80,570,1630);
  $('map-info').textContent='Adjust the selected settings.';status(error.message,true);
 }
}
function choices(id,items,selected){
 const el=$(id);el.replaceChildren(...items.map(([label,v])=>new Option(label,v)));
 el.value=selected||'';
}
function stack(){
 const focus=value('focus');
 choices('layers',layers.map(l=>[(l.visible?'● ':'○ ')+(l.data.image?'Raster · ':'')+l.name,l.id]),current?.id);
 const visible=layers.filter(l=>l.visible);
 choices('focus',[['All visible layers',''],...visible.map(l=>[l.name,l.id])],visible.some(l=>l.id===focus)?focus:'');
 $('raise').disabled=!current||layers[0]===current;
 $('lower').disabled=!current||layers.at(-1)===current;
 $('visibility').textContent=current?.visible?'Hide':'Show';
 $('remove').disabled=$('visibility').disabled=$('legend-show').disabled=!current;
 $('map-sample').disabled=!!layers.length;tools?.refresh();
}
const controls={marker:'marker',pattern:'pattern',method:'method',cuts:'cuts',reverse:'reverse',family:'family',rotation:'rotation',halo:'halo',dx:'dx',dy:'dy','layer-name':'name',panel:'panel',mode:'mode',palette:'palette','map-colour':'colour',outline:'outline',
 'map-opacity':'opacity','map-stroke':'width',dash:'dash',radius:'radius',labels:'labels',font:'font',ink:'ink',
 'map-raster-opacity':'opacity','map-raster-legend':'legendText','map-field':'field'};
function legendEditor(){
 const target=$('class-list');target.replaceChildren();
 const l=current;if(!l)return;
 if(l.data.image){target.textContent='Edit raster classes under Symbology & labels.';return;}
 let entries;
 try{entries=D.classify(l).entries;}catch(error){target.textContent=error.message;return;}
 entries.forEach((item,i)=>{
  const row=document.createElement('div'),colour=document.createElement('input'),label=document.createElement('input');
  colour.type='color';colour.value=item.color;label.type='text';label.value=item.label;label.maxLength=60;
  colour.setAttribute('aria-label','Symbol colour '+(i+1));label.setAttribute('aria-label','Legend label '+(i+1));
  colour.addEventListener('input',()=>{
   if(l.mode==='single'){$('map-colour').value=l.colour=colour.value;}
   else l.edits.set(i,{...l.edits.get(i),color:colour.value});
   draw();
  });
  label.addEventListener('input',()=>{l.edits.set(i,{...l.edits.get(i),label:label.value.trim()||item.label});draw();});
  row.append(colour,label);target.append(row);
 });
}
function fields(){
 const l=current,keys=D.attributes(l);
 const possible=l.mode==='categories'?M.fields(l.data):keys.filter(k=>l.data.features.some(f=>{
  const n=f.properties[k];return (typeof n==='number'||typeof n==='string'&&n.trim())&&Number.isFinite(Number(n));
 }));
 $('classification').hidden=l.mode==='single';$('map-colour').disabled=l.mode!=='single';
 if(!possible.includes(l.field))l.field=possible[0]||'';
 choices('map-field',possible.length?possible.map(k=>[k,k]):[['No eligible fields','']],l.field);
 choices('labels',[['No labels',''],...keys.map(k=>[k,k])],l.labels);
 $('type-options').hidden=!l.labels;
}
function select(l){
 current=l;stack();
 $('editor').hidden=!l;$('no-layer').hidden=!!l;
 $('legend-show').checked=!!l?.legend;
 if(l){
  $('raster-style').hidden=!l.data.image;$('vector-style').hidden=!!l.data.image;
  for(const [id,key] of Object.entries(controls))$(id).value=String(l[key]);
  if(!l.data.image)fields();
 }
 legendEditor();
}
for(const [id,key] of Object.entries(controls))on(id,'input',()=>{
 const l=current;if(!l)return;
 l[key]=typeof l[key]==='number'?Math.min(Number($(id).max||Infinity),Math.max(Number($(id).min||-Infinity),Number(value(id)))):value(id);
 if(key==='panel'&&['c','d'].includes(l.panel)&&['compare','satellite'].includes(value('layout'))){l.panel='both';$('panel').value='both';}
 if(key==='name'){l.name=l.name||'Untitled layer';stack();}
 if(['field','mode','palette','method','cuts','reverse'].includes(key)){
  l.edits.clear();
  if(key==='mode'){
   l.palette=['graduated','proportional'].includes(l.mode)?'blues':'coast';$('palette').value=l.palette;
   fields();
   if(l.mode!=='single'&&!l.field){
    l.mode='single';$('mode').value=l.mode;fields();legendEditor();draw();
    status('No eligible attribute. Categories need up to eight values and graduated colours need numbers.',true);return;
   }
  }
 }
 if(key==='labels')$('type-options').hidden=!l.labels;
 if(['name','mode','field','palette','colour','method','cuts','reverse'].includes(key))legendEditor();
 draw();
});
on('layers','change',()=>{select(layers.find(l=>l.id===value('layers')));$('symbols').open=true;draw();});
on('legend-show','change',()=>{if(current)current.legend=$('legend-show').checked;draw();});
on('visibility','click',()=>{if(current)current.visible=!current.visible;stack();draw();});
on('remove','click',()=>{tools?.clearZoom();const i=layers.indexOf(current);if(i<0)return;layers.splice(i,1);select(layers[i]||layers.at(-1)||null);draw();});
for(const [id,delta] of [['raise',-1],['lower',1]])on(id,'click',()=>{
 const i=layers.indexOf(current);
 if(i<0||!layers[i+delta])return;
 layers.splice(i,1);layers.splice(i+delta,0,current);stack();draw();
});
for(const id of ['caption-only','a','b','focus','map-title','map-source','legend','base','places','map-grid','map-background'])on(id,'input',draw);
function assignFrames(){
 const visible=layers.filter(l=>l.visible);
 const quad=value('layout')==='quad';
 if(['compare','quad','satellite'].includes(value('layout'))){
  if(!quad)for(const l of layers)if(['c','d'].includes(l.panel))l.panel='both';
  const sides=quad?['a','b','c','d']:['a','b'];
  const ordered=value('layout')==='satellite'?visible.filter(l=>l.data.image):visible;
  if(ordered.length>=sides.length&&ordered.every(l=>l.panel==='both'))sides.forEach((side,i)=>ordered[sides.length-1-i].panel=side);
  else if(quad&&ordered.length>=4&&!ordered.some(l=>['c','d'].includes(l.panel))){
   const free=ordered.filter(l=>l.panel==='both');if(free.length>=2){free[0].panel='d';free[1].panel='c';}
  }
  if(current)$('panel').value=current.panel;
 }
}
on('layout','change',()=>{
 assignFrames();
 if(['study','nested'].includes(value('layout'))&&atlas&&value('base')==='none')$('base').value='light';
 draw();
});
function insert(items,bottom=false){
 if(layers.length+items.length>12)throw Error('Keep up to 12 layers. Remove a layer before adding more.');
 const merged=layers.concat(items);
 merged.reduce((b,l)=>M.unionBounds(b,l.data.bounds),null);
 if(merged.reduce((n,l)=>n+(l.data.positions||0),0)>1200000)throw Error('Simplify the layers to a combined 1,200,000 coordinates or fewer.');
 if(bottom)layers.push(...items);else layers.unshift(...items.reverse());
 tools?.clearZoom();$('focus').value='';assignFrames();select(items[0]);
 $('imports').open=false;$('symbols').open=true;draw();
}
function make(data,name,source){
 const l=D.layer(data,name,source,serial);l.id=String(++serial);return l;
}
const picker=$('map-vector'),add=$('map-vector-load'),note=$('vector-note');
function prompt(message,error=false){note.textContent=message;note.classList.toggle('error',error);}
on('map-vector','change',()=>{
 vectorVersion++;add.disabled=!picker.files.length;
 prompt(add.disabled?'Choose files.':D.groups(picker.files).length+' layer(s) selected.');
});
on('map-vector-load','click',async()=>{
 const groups=D.groups(picker.files);if(!groups.length)return;
 const version=++vectorVersion,items=[];
 let reading='';
 add.disabled=true;prompt('Reading layers…');
 try{
  if(groups.length+layers.length>12)throw Error('Choose at most '+(12-layers.length)+' more layers.');
  let assumed=false;
  for(const files of groups){
   const file=files.find(f=>/\.shp$/i.test(f.name))||files[0];
   if(/\.shp$/i.test(file.name)&&!files.some(f=>/\.prj$/i.test(f.name)))assumed=true;
   reading=file.name;
   if(/\.gpkg$/i.test(file.name)){
    const tables=await globalThis.GKSpatial.packageLayers(file,12-layers.length-items.length);
    if(version!==vectorVersion)return;
    for(const table of tables)items.push(make(M.normalizeGeoJSON(table.data,true),table.name.slice(0,65),file.name.slice(0,80)));
    continue;
   }
   const raw=await globalThis.GKVector.read(files,true);if(version!==vectorVersion)return;
   const data=M.normalizeGeoJSON(raw,true);
   items.push(make(data,file.name.replace(/\.[^.]+$/,'').slice(0,65),file.name.slice(0,80)));
  }
  reading='';insert(items);picker.value='';
  const message=items.length+' layer(s) added · '+items.reduce((n,l)=>n+l.data.features.length,0)+' feature(s).'+(assumed?' WGS84 assumed without .prj.':'');
  prompt(message);if(view)status(message);
 }catch(err){
  if(version!==vectorVersion)return;
  add.disabled=false;
  const message=err instanceof SyntaxError?'Invalid GeoJSON.':/fetch|importing a module/i.test(err.message)?'Cannot load the file reader. Check your connection.':err.message;
  const detail=reading?reading+' — '+message:message;
  prompt(detail,true);status(detail,true);
 }
});
const rasterPick=$('map-raster'),rasterButton=$('map-raster-load'),rasterNote=$('raster-note');
const isTiff=f=>/\.tiff?$/i.test(f.name)||f.type==='image/tiff';
function prepareRaster(){
 rasterVersion++;
 const f=rasterPick.files?.[0];$('manual-bounds').hidden=!f||isTiff(f);
 rasterButton.disabled=!f;rasterNote.textContent=f&&!isTiff(f)?'Enter image bounds above.':'GeoTIFF bounds are read automatically.';
}
on('map-raster','change',prepareRaster);
on('map-raster-load','click',async()=>{
 const version=++rasterVersion,file=rasterPick.files?.[0];if(!file)return;
 let url;rasterButton.disabled=true;rasterNote.textContent='Preparing preview…';
 try{
  let data;
  if(isTiff(file))data=await globalThis.GKRaster.read(file);
  else{
   if(!['image/png','image/jpeg'].includes(file.type)||file.size>15*1024*1024)throw Error('Use a PNG or JPEG up to 15 MB.');
   const bounds=M.parseBounds(value('map-raster-bounds'));
   url=URL.createObjectURL(file);const src=new Image();src.src=url;await src.decode();
   if(src.naturalWidth*src.naturalHeight>20000000)throw Error('Use at most 20 megapixels.');
   const image=document.createElement('canvas'),scale=Math.min(1,2400/Math.max(src.naturalWidth,src.naturalHeight));
   image.width=Math.max(1,Math.round(src.naturalWidth*scale));image.height=Math.max(1,Math.round(src.naturalHeight*scale));
   image.getContext('2d').drawImage(src,0,0,image.width,image.height);data={image,bounds,info:'WGS84'};
  }
  if(version!==rasterVersion)return;
  insert([make(data,file.name.slice(0,65),file.name.slice(0,80))],true);
  rasterPick.value='';prepareRaster();rasterNote.textContent=file.name+' · '+data.info;
 }catch(err){if(version===rasterVersion){rasterNote.textContent=err.message;status(err.message,true);rasterButton.disabled=false;}}
 finally{if(url)URL.revokeObjectURL(url);}
});
on('map-sample','click',()=>{
 if(layers.length)return;
 const credit='Synthetic demonstration — not observed data';
 const area=make(M.normalizeGeoJSON({type:'FeatureCollection',features:[
  {type:'Feature',properties:{Name:'Woodland',Class:'Forest',Cover:72},geometry:{type:'Polygon',coordinates:[[[7.2,9.18],[7.32,9.23],[7.43,9.16],[7.37,9.05],[7.25,9.04],[7.2,9.18]]]}},
  {type:'Feature',properties:{Name:'Greenfield',Class:'Agriculture',Cover:48},geometry:{type:'Polygon',coordinates:[[[7.37,9.05],[7.43,9.16],[7.56,9.19],[7.63,9.08],[7.48,8.99],[7.37,9.05]]]}}
 ]}),'Land use',credit);
 Object.assign(area,{mode:'categories',field:'Class',labels:'Name',palette:'land',opacity:75,sample:true});
 const river=make(M.normalizeGeoJSON({type:'LineString',coordinates:[[7.18,9.11],[7.31,9.14],[7.44,9.09],[7.52,9.1],[7.66,9.05]]}),'River',credit);
 Object.assign(river,{colour:'#1264a1',width:6,sample:true});
 $('map-title').value='Land use and waterways · Illustrative study';
 $('map-source').value=credit;insert([area,river]);select(area);
});
on('map-clear','click',()=>{
 tools?.reset();vectorVersion++;rasterVersion++;layers.length=0;serial=0;
 picker.value='';add.disabled=true;prompt('Choose one or more layers.');
 rasterPick.value='';prepareRaster();
 for(const id of ['a','b','map-source'])$(id).value='';
 $('caption-only').checked=false; $('map-title').value='Map layout';$('layout').value='single';$('legend').value='Legend';$('base').value='none';
 $('imports').open=true;$('symbols').open=false;$('ee-status').textContent='';
 select(null);draw();
});
on('map-export','click',()=>{
 if(!view||$('map-export').disabled)return;
 if(tools)return tools.exportMap();
 const large=value('map-size')==='2';
 try{
  if(large){canvas.width=3600;canvas.height=2400;ctx.scale(2,2);draw();}
  if(view)canvas.toBlob(blob=>download(blob,'geokloud-map.png'),'image/png');
 }finally{if(large){canvas.width=1800;canvas.height=1200;draw();}}
});
const year=new Date().getUTCFullYear()-1;
$('ee-start').value=year+'-01-01';$('ee-end').value=year+'-12-31';
on('ee-download','click',()=>{
 try{
  if(!view)throw Error('Add a layer first.');
  const script=D.earth(view.bounds,value('ee-start'),value('ee-end'),value('ee-style'));
  download(new Blob([script],{type:'text/javascript'}),'geokloud-earth-engine.js');
  $('ee-status').textContent='Script prepared for the current extent. Review it before running.';
 }catch(err){$('ee-status').textContent=err.message;}
});
if(!ctx){status('Canvas is unavailable in this browser.',true);return;}
if(globalThis.GKTools)tools=globalThis.GKTools({$,on,value,canvas,ctx,layers,draw,status,download,make,insert,select,choices,
 current:()=>current,atlas:()=>atlas,view:()=>view,resetIds:n=>{serial=n;vectorVersion++;rasterVersion++;}});
select(null);draw();
if(globalThis.GKAtlas)D.atlas(globalThis.GKAtlas).then(data=>{atlas=data;if(value('base')!=='none')draw();}).catch(()=>{status('Local atlas unavailable. Use a plain background.',true);});
try{
 const key='gkResearch.map.v1',raw=sessionStorage.getItem(key);
 if(raw){
  sessionStorage.removeItem(key);const item=JSON.parse(raw);
  if(item&&typeof item.expires==='number'&&item.expires>=Date.now()&&item.expires<=Date.now()+300000&&Array.isArray(item.scenes)&&item.scenes.length<=10){
   $('map-title').value='Catalogue footprints';
   const l=make(M.normalizeGeoJSON(M.sceneCollection(item.scenes)),'Scene bounding boxes','Element 84 Earth Search (STAC metadata)');
   l.scenes=true;insert([l]);
  }
 }
}catch{status('Scene transfer unavailable. Return to the imagery finder.',true);}
})();
