(function(root){
'use strict';
root.GKTools=function({$,on,value,canvas,ctx,layers,draw,status,download,make,insert,select,choices,current,atlas,view,resetIds}){
 const M=root.GKMap,S=root.GKSpatial,O=root.GKOutput,D=root.GKDesign;
 const number=id=>Number(value(id)),shown=id=>$(id).checked;
 const fieldIds=['layout','focus','a','b','c','d','base','map-grid','places','caption-only','legend','map-title','map-source','map-background','loc0','loc1','loc2','institution','paper','pw','ph','margin','direction','dpi','north','scale','transparent','map-size','format'];
 const groups=['loc0','loc1','loc2'];
 let options,page,zoom=null,notes=[],elements={},drag=null,moving=null,chosen='',active=null,rows=[],checks=new Set(),index=0;
 const past=[],future=[];let previous=null,signature='',restoring=false;
 function action(id,fn){
  on(id,'click',async()=>{try{await fn();}catch(e){status(e.message,true);}});
 }
 function snapshot(){
  const fields=Object.fromEntries(fieldIds.map(k=>[k,$(k).type==='checkbox'?shown(k):value(k)]));
  return {version:1,fields,zoom,chosen,notes:notes.map(n=>({...n})),elements:structuredClone(elements),current:current()?.id,
   layers:layers.map(({anchors,edits,...l})=>({...l,offsets:{...l.offsets},edits:[...edits]}))};
 }
 function key(s){
  return JSON.stringify(s,(k,v)=>['data','image','chosen','current'].includes(k)?undefined:v);
 }
 function remember(){
  if(drag||restoring)return;
  const s=snapshot(),k=key(s);
  if(previous&&k!==signature){
   past.push(previous);if(past.length>24)past.shift();future.length=0;
  }
  previous=s;signature=k;
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
 }
 function restore(s){
  restoring=true;
  try{
   zoom=s.zoom;notes=s.notes.map(n=>({...n}));elements=structuredClone(s.elements);chosen=s.chosen;
   layers.splice(0,layers.length,...s.layers.map(l=>({...l,offsets:{...l.offsets},edits:new Map(l.edits)})));
   resetIds(Math.max(0,...layers.map(l=>Number(l.id))));
   select(layers.find(l=>l.id===s.current)||layers[0]||null);
   for(const k of fieldIds){
    const el=$(k);
    if(el.type==='checkbox')el.checked=!!s.fields[k];
    else el.value=s.fields[k]??'';
   }
  }finally{restoring=false;}
  previous=null;draw();
 }
 for(const [id,from,to] of [['undo',past,future],['redo',future,past]])action(id,()=>{
  if(!from.length)return;
  to.push(snapshot());restore(from.pop());
 });
 const imageURL=img=>img.toDataURL('image/png');
 action('save-project',()=>{
  const s=snapshot();
  for(const l of s.layers)if(l.data.image)l.data={...l.data,image:imageURL(l.data.image)};
  for(const n of s.notes)if(n.image)n.image=imageURL(n.image);
  const file=new Blob([JSON.stringify(s)],{type:'application/json'});
  if(file.size>128*1024*1024)throw Error('This project exceeds 128 MB. Remove some rasters.');
  download(file,'GeoKloud-map.project.json');
  status('Saved a local project with vector data and raster previews. Keep your original rasters.');
 });
 async function readImage(src,limit){
  if(!/^data:image\/(png|jpeg);base64,/.test(src))throw Error('Unsupported embedded image.');
  const image=new Image();image.src=src;await image.decode();
  if(image.width*image.height>limit)throw Error('Embedded image too large.');
  const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0);return c;
 }
 action('open-project',()=>$('project-file').click());
 on('project-file','change',async()=>{
  const file=$('project-file').files[0];if(!file)return;$('project-file').value='';
  try{
   if(file.size>128*1024*1024)throw Error('Project exceeds 128 MB.');
   const s=JSON.parse(await file.text());
   if(s.version!==1||!Array.isArray(s.layers)||s.layers.length>12||!Array.isArray(s.notes)||s.notes.length>30||!s.fields||!s.elements)throw Error('Invalid Map Studio project.');
   if(typeof s.fields!=='object'||typeof s.elements!=='object')throw Error('Invalid project settings.');
   let positions=0,bounds=null;
   const ids=new Set();
   for(const l of s.layers){
    if(!/^\d{1,8}$/.test(l.id)||ids.has(l.id)||!Array.isArray(l.edits)||l.edits.length>10)throw Error('Invalid layer.');
    ids.add(l.id);delete l.anchors;
    if(!l.offsets||typeof l.offsets!=='object'||Object.values(l.offsets).some(v=>!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)))throw Error('Invalid label offsets.');
    if(l.edits.some(pair=>!Array.isArray(pair)||!Number.isInteger(pair[0])||!pair[1]||typeof pair[1]!=='object'||Object.keys(pair[1]).some(k=>!['color','label'].includes(k)||typeof pair[1][k]!=='string')))throw Error('Invalid legend edits.');
    if(l.data.image){
     if(!M.validBounds(l.data.bounds))throw Error('Invalid image extent.');
     l.data={bounds:l.data.bounds,image:await readImage(l.data.image,6000000)};
    }else l.data=M.normalizeGeoJSON(l.data,true);
    positions+=l.data.positions||0;bounds=M.unionBounds(bounds,l.data.bounds);
    if(positions>1200000)throw Error('Project exceeds coordinate budget.');
    const template=D.layer(l.data,'','',0);
    for(const [k,v] of Object.entries(template))if(typeof v==='string'&&typeof l[k]!=='string')throw Error('Invalid style field.');
    for(const [k,v] of Object.entries(template))if(typeof v==='number'&&(!Number.isFinite(l[k])||Math.abs(l[k])>500))throw Error('Invalid layer style.');
    D.classify({...l,edits:new Map(l.edits)});
   }
   for(const n of s.notes){
    if(!/^Item [0-9]+$/.test(n.key)||![n.w,n.h].every(x=>Number.isFinite(x)&&x>0&&x<=1800))throw Error('Invalid annotation.');
    if(n.image)n.image=await readImage(n.image,4000000);
   }
   for(const e of Object.values(s.elements))if(![e.k,e.x,e.y].every(Number.isFinite)||e.k<.35||e.k>2)throw Error('Invalid placement.');
   if(s.zoom&&(!Array.isArray(s.zoom)||s.zoom.length!==4||!s.zoom.every(Number.isFinite)||s.zoom[0]>s.zoom[2]||s.zoom[1]>s.zoom[3]||s.zoom.some(x=>Math.abs(x)>180)))throw Error('Invalid zoom.');
   restore(s);status('Project opened. Undo returns to your previous map.');
  }catch(e){status('Cannot open project. '+e.message,true);}
 });
 function refresh(){
  const l=current();
  for(const id of groups)choices(id,[['Automatic',''],...layers.filter(x=>x.visible).map(x=>[x.name,x.id])],value(id));
  choices('boundary',layers.filter(x=>x!==l&&x.data.features?.every(f=>f.geometry.type.includes('Polygon'))).map(x=>[x.name,x.id]),value('boundary'));
  if($('boundary').selectedIndex<0)$('boundary').selectedIndex=0;
  if(active!==l){active=l;checks.clear();index=0;$('query').value='';moving=null;table();}
 }
 const selected=()=>checks.size?[...checks]:rows;
 function table(){
  const features=current()?.data.features||[],q=value('query').toLowerCase(),target=$('records-table');
  target.replaceChildren();rows=[];
  if(!features.length){$('counts').textContent='Select a vector layer.';return;}
  features.forEach((f,i)=>{if(!q||Object.values(f.properties).some(v=>String(v).toLowerCase().includes(q)))rows.push(i);});
  index=Math.min(Math.max(0,index),Math.max(0,Math.ceil(rows.length/15)-1));
  function row(values,tag){
   const tr=document.createElement('tr');
   for(const s of values){const cell=document.createElement(tag);if(typeof s==='object'&&s)cell.append(s);else cell.textContent=s??'';tr.append(cell);}
   target.append(tr);
  }
  const keys=D.attributes(current()).slice(0,64);
  row(['#','ha','km²',...keys],'th');
  function summary(){
   const list=selected(),sum=list.reduce((n,i)=>n+(S.area(features[i].geometry)||0),0);
   $('counts').textContent=rows.length+' matches · '+checks.size+' checked · '+(index+1)+' / '+Math.max(1,Math.ceil(rows.length/15))+' · '+(sum*100).toFixed(2)+' ha / '+sum.toFixed(4)+' km²';
  }
  for(const i of rows.slice(index*15,index*15+15)){
   const f=features[i],a=S.area(f.geometry),input=document.createElement('input');
   input.type='checkbox';input.checked=checks.has(i);input.setAttribute('aria-label','Record '+(i+1));
   input.onchange=()=>{if(input.checked)checks.add(i);else checks.delete(i);summary();};
   row([input,a===null?'—':(100*a).toFixed(2),a===null?'—':a.toFixed(4),...keys.map(k=>f.properties[k])],'td');
  }
  $('prev').disabled=index===0;$('next').disabled=(index+1)*15>=rows.length;summary();
 }
 on('query','input',()=>{checks.clear();index=0;table();});
 action('prev',()=>{index--;table();});action('next',()=>{index++;table();});
 action('uncheck',()=>{checks.clear();table();});
 function subset(){
  if(!current()?.data.features||!selected().length)throw Error('Select a vector layer with matching rows.');
  return M.normalizeGeoJSON({type:'FeatureCollection',features:selected().map(i=>current().data.features[i])},true);
 }
 action('zoom',()=>{zoom=subset().bounds;draw();});
 action('unzoom',()=>{zoom=null;$('focus').value='';draw();});
 action('subset',()=>{insert([make(subset(),current().name+' · selection',current().source)]);});
 action('clip',async()=>{
  const l=current(),mask=layers.find(x=>x.id===value('boundary'));
  if(!mask)throw Error('Add a separate polygon boundary first.');
  status('Clipping features…');
  const result=await S.clip(subset().features,mask.data.features);
  if(!layers.includes(l)||!layers.includes(mask))return;
  insert([make(M.normalizeGeoJSON(result,true),l.name+' · clipped',l.source+' / '+mask.source)]);
 });
 action('reproject',async()=>{
  const code=number('epsg'),data=subset(),crs=await S.projection(code);
  const json=S.convert(data,p=>crs.forward(p));
  if(code!==4326)json.crs={type:'name',properties:{name:'EPSG:'+code}};
  download(new Blob([JSON.stringify(json)],{type:'application/json'}),'features-'+code+(code===4326?'.geojson':'.json'));
 });
 action('offset',()=>{
  const l=current();
  if(checks.size!==1||!l?.labels||!l.visible||!view()||['compare','quad','satellite'].includes(value('layout')))throw Error('Enable labels and check one row on a visible layer in a single map.');
  moving={l,i:[...checks][0]};status('Click the new label position in the map. Escape cancels.');
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){moving=null;draw();}});
 function paper(){
  const screen=value('paper')==='screen';
  const p=O.paper(value('paper'),value('direction'),number('dpi'),number('pw'),number('ph'),number('margin'));
  if(p.H>6500||p.width>p.height*4)throw Error('Choose a less elongated page or reduce the margins.');
  if(screen){
   const f=number('map-size')*6;
   p.px=Math.round(p.width*f);p.py=Math.round(p.height*f);
  }
  return p;
 }
 function prepare(o){
  options=o;page=paper();
  for(const id of ['c','d','institution','north','scale',...groups])o[id]=value(id);
  Object.assign(o,{height:page.H,zoom,notes,elements,transparent:shown('transparent')&&['png','svg'].includes(value('format'))});
  $('quad-options').hidden=o.layout!=='quad';$('nested-controls').hidden=o.layout!=='nested';$('report-controls').hidden=o.layout!=='report';
  $('break-options').hidden=!['graduated','proportional'].includes(current()?.mode);
  $('manual-cuts').hidden=current()?.method!=='manual';
  $('map-size').hidden=value('paper')!=='screen'||value('format')==='svg';
  $('custom-size').hidden=value('paper')!=='custom';$('dpi').disabled=value('paper')==='screen'||value('format')==='svg';
  $('transparent').disabled=!['png','svg'].includes(value('format'));
  canvas.width=Math.round(1800*Math.min(1,page.width/page.height));canvas.height=Math.round(canvas.width*page.height/page.width);
  canvas.style.width='min(100%, '+(64*page.width/page.height)+'vh)';
  ctx.setTransform(canvas.width/page.width,0,0,canvas.height/page.height,0,0);
  if(!o.transparent){ctx.fillStyle='white';ctx.fillRect(0,0,page.width,page.height);}
  ctx.translate(page.left,page.margin);ctx.scale(page.unit,page.unit);
  $('dimensions').textContent=(value('format')==='svg'?'Editable SVG':page.px+' × '+page.py+' px')+' · '+page.width+' × '+page.height+' mm · '+(zoom?'Selection extent':value('paper')==='screen'?'Screen preset':'Print preset');
 }
 function sync(){
  const t=elements[chosen]||{x:0,y:0,k:1};
  $('posx').value=Math.round(t.x);$('posy').value=Math.round(t.y);$('scale-item').value=Math.round(t.k*100);
  $('delete-item').disabled=!notes.some(n=>n.key===chosen);
 }
 function after(result){
  remember();
  const list=$('checks');list.replaceChildren();
  if(!result){$('quality').querySelector('summary').textContent='Quality review';$('checks').textContent='Add visible data and resolve any preview errors first.';return;}
  const {metrics:m,warnings,boxes}=result;
  const keys=Object.keys(boxes);
  if(!keys.includes(chosen))chosen='Legend';
  if(!drag){choices('element',keys.map(k=>[k,k]),chosen);sync();}
  const b=boxes[chosen];
  if($('designer').open&&b){
   ctx.save();ctx.strokeStyle='#087ec9';ctx.setLineDash([9,6]);ctx.lineWidth=4;ctx.strokeRect(b.x,b.y,b.width,b.height);
   ctx.fillStyle='#087ec9';ctx.fillRect(b.x+b.width-12,b.y+b.height-12,24,24);ctx.restore();
  }
  const messages=[...warnings];
  if(m.conflicts||m.omitted)messages.push(m.conflicts+' label conflicts · '+m.omitted+' labels outside the frame or over the limit.');
  if(m.missing)messages.push(m.missing+' features without numeric data.');
  if(tooLarge()&&value('format')!=='svg')messages.push('Raster exceeds the export limit. Choose SVG or reduce dimensions.');
  if(value('format')!=='svg'&&page.px*25.4/page.width<299)messages.push('Below 300 DPI at this page size.');
  if(options.layout==='quad'&&!['a','b','c','d'].every(k=>layers.some(l=>l.visible&&l.panel===k)))messages.push('Some panels have only shared layers. Check frame assignments.');
  for(const k of keys)if(k!=='Map'&&k!=='Title'&&!k.startsWith('Item')){
   const a=boxes[k],b=boxes.Map;
   if(a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height)messages.push(k+' overlaps the map. Check placement.');
  }
  const furniture=keys.filter(k=>!['Map','Title'].includes(k)&&!k.startsWith('Item'));
  furniture.forEach((k,i)=>{
   const a=boxes[k];
   for(const other of furniture.slice(i+1)){
    const b=boxes[other];
    if(a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height)messages.push(k+' and '+other+' overlap.');
   }
  });
  $('quality').querySelector('summary').textContent='Quality review · '+messages.length+' flags';
  for(const msg of [...messages,'Scale bar at centre latitude · WGS84 local equirectangular','Legend, data gaps, class colours, labels and page bounds checked.']){
   const li=document.createElement('li');li.textContent=msg;list.append(li);
  }
 }
 function tooLarge(){return page.px*page.py>40000000||Math.max(page.px,page.py)>16000;}
 for(const id of ['c','d','institution','north','scale','direction','paper','margin','pw','ph','map-size','format','dpi','transparent',...groups])on(id,'input',draw);
 on('focus','input',()=>{zoom=null;draw();});
 on('layout','change',()=>{zoom=null;draw();});
 on('element','change',()=>{chosen=value('element');draw();});
 on('designer','toggle',()=>{canvas.parentElement.classList.toggle('editing',$('designer').open);draw();});
 for(const id of ['posx','posy','scale-item'])on(id,'change',()=>{
  if(!chosen)return;
  elements[chosen]={x:number('posx'),y:number('posy'),k:Math.max(.35,Math.min(2,number('scale-item')/100))};draw();
 });
 action('reset-item',()=>{delete elements[chosen];draw();});
 action('delete-item',()=>{notes=notes.filter(n=>n.key!==chosen);delete elements[chosen];chosen='Legend';draw();});
 function add(kind,image){
  if(notes.length>=30)throw Error('Use at most 30 annotations.');
  let i=1;while(notes.some(n=>n.key==='Item '+i))i++;
  chosen='Item '+i;
  const w=image?Math.min(320,260*image.width/image.height):kind==='text'?550:230;
  notes.push({key:chosen,kind,image,color:value('note-colour'),text:value('annotation')||'Annotation',w,h:image?w*image.height/image.width:kind==='text'?40:125});
  elements[chosen]={x:20*i,y:20*i,k:1};draw();
 }
 for(const kind of ['text','arrow','box'])action('add-'+kind,()=>add(kind));
 action('add-logo',()=>$('logo').click());
 on('logo','change',()=>{
  const f=$('logo').files[0];$('logo').value='';if(!f)return;
  if(f.size>4000000){status('Use a PNG or JPEG logo under 4 MB.',true);return;}
  const reader=new FileReader();
  reader.onload=async()=>{try{add('logo',await readImage(reader.result,4000000));}catch(e){status(e.message,true);}};
  reader.readAsDataURL(f);
 });
 function point(e){
  const r=canvas.getBoundingClientRect();
  return [((e.clientX-r.left)*page.width/r.width-page.left)/page.unit,((e.clientY-r.top)*page.height/r.height-page.margin)/page.unit];
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!view())return;
  const [x,y]=point(e),{boxes,bounds}=view();
  if(moving){
   const {l,i}=moving;moving=null;
   const f=l.data.features[i],a=D.anchor(f.geometry);
   if(!a)return;
   const [u,v]=M.transform(bounds,boxes.Map).project(a);
   l.offsets[i]=[x-u-l.dx,y-v-l.dy+(f.geometry.type.includes('Point')?l.radius+18:0)];draw();return;
  }
  if(!$('designer').open)return;
  const hit=k=>{const b=boxes[k];return b&&x>=b.x-10&&y>=b.y-10&&x<=b.x+b.width+16&&y<=b.y+b.height+16;};
  chosen=hit(chosen)?chosen:Object.keys(boxes).reverse().find(hit);
  if(!chosen)return;
  const b=boxes[chosen],resize=Math.abs(x-b.x-b.width)<32&&Math.abs(y-b.y-b.height)<32;
  drag={x,y,b,resize,base:elements[chosen]||{x:0,y:0,k:1}};
  canvas.setPointerCapture(e.pointerId);$('element').value=chosen;sync();draw();
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag)return;
  const [x,y]=point(e),{base,b,resize}=drag,dx=x-drag.x,dy=y-drag.y;
  const snap=x=>Math.round(x/10)*10;
  elements[chosen]=resize?{...base,k:Math.max(.35,Math.min(2,Math.round(100*base.k*(1+(dx*b.width+dy*b.height)/(b.width*b.width+b.height*b.height)))/100))}:{...base,x:snap(base.x+dx),y:snap(base.y+dy)};
  sync();draw();
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{if(drag){drag=null;draw();}});
 async function exportMap(){
  try{
   const format=value('format'),p=page;
   const paint=c=>root.GKRender(c,layers,options,atlas());
   if(format==='svg'){
    const svg=O.svg(document.createElement('canvas').getContext('2d'),p,paint);
    download(new Blob([svg],{type:'image/svg+xml'}),'geokloud-map.svg');return;
   }
   if(tooLarge())throw Error('Use SVG or lower the print DPI. This raster exceeds the browser limit.');
   const c=document.createElement('canvas');c.width=p.px;c.height=p.py;
   const g=c.getContext('2d');g.scale(p.px/p.width,p.py/p.height);
   if(!options.transparent){g.fillStyle='white';g.fillRect(0,0,p.width,p.height);}
   g.translate(p.left,p.margin);g.scale(p.unit,p.unit);paint(g);
   const mime=format==='png'?'image/png':'image/jpeg';
   const file=await new Promise(resolve=>c.toBlob(resolve,mime,.96));c.width=c.height=1;
   if(!file)throw Error('Export failed. Reduce the page size.');
   const bytes=new Uint8Array(await file.arrayBuffer());
   const output=format==='pdf'?O.pdf(bytes,p.width,p.height,p.px,p.py):new Blob([O.density(bytes,mime,Math.round(p.px*25.4/p.width))],{type:mime});
   download(output,'geokloud-map.'+format);
  }catch(e){status(e.message,true);}
 }
 function reset(){
  elements={};notes=[];zoom=null;chosen='';moving=null;
  for(const k of ['c','d','institution'])$(k).value='';
  for(const k of ['paper','direction','format','north','scale','dpi','map-size'])$(k).selectedIndex=0;
  $('transparent').checked=false;$('margin').value='0';
 }
 return {prepare,after,refresh,exportMap,reset,clearZoom:()=>{zoom=null;}};
};
})(globalThis);
