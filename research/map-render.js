(function(root){
'use strict';
const M=typeof module==='object'?require('./map-core.js'):root.GKMap;
const D=typeof module==='object'?require('./map-design.js'):root.GKDesign;
const navy='#071b35',blue='#195987',muted='#52677b';
function render(ctx,layers,o,atlas){
 const title=o.title||'Map layout',visible=layers.filter(l=>l.visible);
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
 function text(s,x,y,size,max,c=navy,bold=false){
  ctx.fillStyle=c;ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
  ctx.fillText(String(s),x,y,max);
 }
 function line(x,y,u,v,c,width=2){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();
 }
 function box(p,c){ctx.strokeStyle=c;ctx.lineWidth=2;ctx.strokeRect(p.x,p.y,p.width,p.height);}
 const layout=o.layout||'single',quad=layout==='quad',compare=quad||layout==='compare'||layout==='satellite',study=layout==='study'||layout==='nested';
 const H=o.height||1200,extra=H-1200,boxes={},warnings=[],metrics={conflicts:0,omitted:0,missing:0};
 function place(key,x,y,width,height){
  const e=o.elements?.[key]||{},k=e.k||1;
  const b={x:x+(e.x||0),y:y+(e.y||0),width:width*k,height:height*k,k};
  boxes[key]=b;
  if(b.x<0||b.y<0||b.x+b.width>1801||b.y+b.height>H+1)warnings.push(key+' extends beyond the page.');
  return b;
 }
 function start(key,x,y,w,h){
  const b=place(key,x,y,w,h);ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.k,b.k);ctx.translate(-x,-y);return b;
 }
 const finish=()=>ctx.restore();
 const publication=layout==='publication'||o.publication;
 const top=publication?45:167;
 const main=place('Map',55,top,1260,1060+extra-top);
 if(!o.transparent)rect(0,0,1800,H,'white');
 if(!publication){
  start('Title',0,0,1800,134);
  const banner=layout==='relief'?'#8c3035':layout==='report'?'#114b52':navy;
  rect(0,0,1800,134,banner);
  text(title,55,84,50,layout==='report'?1250:1675,'white',true);
  if(layout==='report')text(o.institution||'Technical report',1330,80,27,410,'white',true);
  if(layout==='relief')rect(0,126,1800,8,'#efb750');
  finish();
 }
 if(!visible.length){
  rect(main.x,main.y,main.width,main.height,'#eef4fa');
  text('Add a layer or load the sample map',122,565,42,1100,blue,true);
  text('Layer styling, labels and the legend will appear here.',122,622,30,1100,muted);
  return null;
 }
 const styles=new Map(visible.map(l=>[l,D.classify(l)]));
 const extent=visible.reduce((b,l)=>M.unionBounds(b,l.data.bounds),null);
 const focus=visible.find(l=>l.id===o.focus);
 const bounds=o.zoom||focus?.data.bounds||extent;
 for(const l of visible){
  const {entries,indexes}=styles.get(l);
  if(!l.legend)warnings.push(l.name+' is omitted from the legend.');
  if(l.data.image&&!l.legendText)warnings.push(l.name+' has no raster class key. Check whether it needs one.');
  if(l.opacity===0&&!l.width)warnings.push(l.name+' is invisible.');
  if(indexes)metrics.missing+=indexes.filter(i=>entries[i].missing).length;
  if(l.mode==='proportional'&&styles.get(l).radii.every(r=>r===0))warnings.push(l.name+' has no positive symbol sizes.');
  if(l.opacity===0&&l.data.image)warnings.push(l.name+' raster is transparent.');
  const rgb=e=>[1,3,5].map(i=>parseInt(e.color.slice(i,i+2),16));
  if(entries.some((a,i)=>entries.slice(i+1).some(b=>Math.hypot(...rgb(a).map((v,j)=>v-rgb(b)[j]))<50)))warnings.push(l.name+' has similar class colours.');
 }
 if(layout==='nested'&&!o.focus&&!o.zoom)warnings.push('Fit to the site layer to locate it in wider boundaries.');
 if(layout==='satellite'&&visible.filter(l=>l.data.image).length<2)warnings.push('Satellite comparison needs two georeferenced images.');
 if(compare&&!quad&&visible.some(l=>l.panel==='c'||l.panel==='d'))warnings.push('Layers in C or D are outside this two-panel layout.');
 if(!o.source)warnings.push('Review automatic source names and add dates or attribution.');
 if(bounds[2]-bounds[0]>15)warnings.push('Wide extent. Check distortion before measuring.');

 const showBase=atlas&&o.base!=='none',dark=showBase&&o.base==='night';
 const bg=dark?'#142940':showBase?'#d9edf5':o.background;
 const ink=dark?'#e4f3ff':navy;
 function backdrop(t,p){
  if(!showBase)return;
  const dx=p.width/2/(t.factor*t.lonKm),dy=p.height/2/(t.factor*t.latKm);
  const strokes=dark?['#73889b','#526f89','#51b9d3']:['#9eafba','#bcc4ba','#6aaac9'];
  atlas.groups.forEach((group,g)=>{
   ctx.lineWidth=g===1?1.2:2;ctx.strokeStyle=strokes[g];
   for(const {w,s,e,n,coords} of group){
    if(w>t.cx+dx||e<t.cx-dx||s>t.cy+dy||n<t.cy-dy)continue;
    ctx.beginPath();
    for(let i=0;i<coords.length;i+=2){
     const xy=t.project([coords[i],coords[i+1]]);
     if(i)ctx.lineTo(...xy);else ctx.moveTo(...xy);
    }
    if(!g){ctx.fillStyle=dark?'#293f53':'#f2f2e9';ctx.fill();}
    ctx.stroke();
   }
  });
 }
 function grid(t,p){
  for(const horiz of [false,true]){
   const span=(horiz?p.height:p.width)/(t.factor*(horiz?t.latKm:t.lonKm)),centre=horiz?t.cy:t.cx;
   const power=10**Math.floor(Math.log10(span/5)),step=power*[1,2,5,10].find(k=>k*power>=span/5);
   ctx.save();ctx.setLineDash([6,7]);
   for(let k=Math.ceil((centre-span/2)/step);k*step<centre+span/2;k++){
    const v=k*step;
    if(Math.abs(v)>(horiz?85:180))continue;
    const label=Math.abs(v).toFixed(Math.max(0,-Math.round(Math.log10(power))))+'°'+(horiz?v<0?'S':'N':v<0?'W':'E');
    const [x,y]=t.project(horiz?[t.cx,v]:[v,t.cy]);
    if(horiz)line(p.x,y,p.x+p.width,y,'#7995aa99',1.5);
    else line(x,p.y,x,p.y+p.height,'#7995aa99',1.5);
    if(horiz?y>p.y+29:x<p.x+p.width-104)text(label,horiz?p.x+7:x+6,horiz?y-7:p.y+p.height-10,17,100,ink,true);
   }
   ctx.restore();
  }
 }
 function marker(x,y,r,m){
  if(m==='hospital'){
   [[-1,-.33],[-.33,-.33],[-.33,-1],[.33,-1],[.33,-.33],[1,-.33],[1,.33],[.33,.33],[.33,1],[-.33,1],[-.33,.33],[-1,.33]].forEach(([a,b],i)=>ctx[i?'lineTo':'moveTo'](x+a*r,y+b*r));ctx.closePath();
  }else if(m==='school'||m==='house'){
   ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x+r,y+r);ctx.lineTo(x-r,y+r);ctx.closePath();
   if(m==='school')ctx.rect(x-r*.42,y,r*.84,r*.8);
  }else if(m==='square')ctx.rect(x-r,y-r,r*2,r*2);
  else ctx.arc(x,y,r,0,Math.PI*2);
 }
 function hatch(l,b){
  if(!l.pattern||l.pattern==='plain')return;
  ctx.save();ctx.clip('evenodd');ctx.beginPath();ctx.lineWidth=1.6;ctx.strokeStyle=l.outline;ctx.setLineDash([]);
  const [x,y,u,v]=b;
  for(let a=x-(v-y);a<u;a+=14){
   ctx.moveTo(a,y);ctx.lineTo(a+v-y,v);
   if(l.pattern==='cross'){ctx.moveTo(a,v);ctx.lineTo(a+v-y,y);}
  }
  ctx.stroke();ctx.restore();
 }
 function geometry(g,t,l,color,radius,p){
  const type=g.type.replace('Multi',''),sets=g.type.startsWith('Multi')?g.coordinates:[g.coordinates];
  ctx.lineWidth=l.width;ctx.lineJoin='round';ctx.strokeStyle=type==='LineString'?color:l.outline;
  ctx.setLineDash(l.dash==='dash'?[14,9]:l.dash==='dot'?[3,6]:[]);
  for(const part of sets){
   ctx.beginPath();
   const bb=[Infinity,Infinity,-Infinity,-Infinity];
   if(type==='Point'){if(radius===0)continue;marker(...t.project(part),radius??l.radius,l.marker);}
   else for(const ring of type==='Polygon'?part:[part]){
    ring.forEach((pt,i)=>{
     const [x,y]=t.project(pt);
     bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],y);bb[2]=Math.max(bb[2],x);bb[3]=Math.max(bb[3],y);
     if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    });
    if(type==='Polygon')ctx.closePath();
   }
   if(type!=='LineString'){
    ctx.fillStyle=color;ctx.globalAlpha=l.opacity/100;ctx.fill('evenodd');ctx.globalAlpha=1;
   }
   if(l.width>0)ctx.stroke();
   if(type==='Polygon')hatch(l,[Math.max(p.x,bb[0]),Math.max(p.y,bb[1]),Math.min(p.x+p.width,bb[2]),Math.min(p.y+p.height,bb[3])]);
  }
 }
 function frame(p,b,stack,locator=false){
  const t=M.transform(b,p),taken=[];
  ctx.save();ctx.beginPath();ctx.rect(p.x,p.y,p.width,p.height);ctx.clip();
  if(showBase||!o.transparent)rect(p.x,p.y,p.width,p.height,bg);backdrop(t,p);
  for(const l of [...stack].reverse()){
   ctx.save();
   if(l.data.image){
    const [w,s,e,n]=l.data.bounds,[x,y]=t.project([w,n]),[u,v]=t.project([e,s]);
    ctx.globalAlpha=l.opacity/100;ctx.drawImage(l.data.image,x,y,u-x,v-y);
   }else{
    const {entries,indexes,radii}=styles.get(l);
    l.data.features.forEach((f,i)=>geometry(f.geometry,t,l,entries[indexes[i]].color,radii?.[i],p));
   }
   ctx.restore();
  }
  if(!locator&&o.grid)grid(t,p);
  function label(point,name,size,colour,offset=0,l={},index){
   if(!point||!name)return;
   const [x,y]=t.project(point);
   if(x<p.x||x>p.x+p.width||y<p.y||y>p.y+p.height)return;
   if(l.labels&&taken.length>=100){metrics.omitted++;return;}
   ctx.font='bold '+size+'px '+(l.family||'Arial')+', sans-serif';
   const width=ctx.measureText(name).width,angle=(l.rotation||0)*Math.PI/180;
   const [dx,dy]=l.offsets?.[index]||[0,0],cx=x+(l.dx||0)+dx,cy=y+offset+(l.dy||0)+dy;
   const w=Math.abs(Math.cos(angle))*width+Math.abs(Math.sin(angle))*size,h=Math.abs(Math.sin(angle))*width+Math.abs(Math.cos(angle))*size;
   const u=cx-w/2,v=cy-h/2;
   if(u<p.x+6||u+w>p.x+p.width-6||v<p.y+5||v+h>p.y+p.height-6){if(l.labels)metrics.omitted++;return;}
   if(taken.some(([a,b,c,d])=>u<c+6&&u+w>a-6&&v<d+4&&v+h>b-4)){if(l.labels)metrics.conflicts++;return;}
   taken.push([u,v,u+w,v+h]);
   const rgb=parseInt(colour.slice(1),16);
   ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
   ctx.strokeStyle=((rgb>>16)*299+((rgb>>8)&255)*587+(rgb&255)*114>145000)?'#0c1e2a':'#ffffff';ctx.lineWidth=l.halo??5;ctx.lineJoin='round';
   if(l.halo!==0)ctx.strokeText(name,-width/2,size*.35);ctx.fillStyle=colour;ctx.fillText(name,-width/2,size*.35);ctx.restore();
  }
  if(!locator){
   for(const l of stack)if(l.labels&&!l.data.image){
    for(const [index,f] of l.data.features.entries()){
     const name=String(f.properties[l.labels]??'').trim();
     if(name){
      l.anchors??=new WeakMap();
      if(!l.anchors.has(f))l.anchors.set(f,D.anchor(f.geometry));
      label(l.anchors.get(f),name,l.font,l.ink,f.geometry.type.includes('Point')?-l.radius-18:0,l,index);
     }
    }
   }
   if(showBase&&o.places){
    const max=taken.length+(compare?7:14);
    for(const [lon,lat,name] of atlas.places){
     if(taken.length>=max)break;
     label([lon,lat],name,18,dark?'#cedce9':'#586673');
    }
   }
  }
  ctx.restore();box(p,'#8ba4b9');return t;
 }
 let factor;
 if(compare){
  for(const [i,side] of (quad?['a','b','c','d']:['a','b']).entries()){
   const h=quad?(main.height-24)/2:main.height,w=(main.width-24)/2;
   const p={x:main.x+i%2*(w+24),y:main.y+Math.floor(i/2)*(h+24)+52,width:w,height:h-52};
   const stack=visible.filter(l=>l.panel==='both'||l.panel===side);
   if(!stack.length)throw Error('Assign at least one visible layer to each comparison frame.');
   text(side.toUpperCase()+'   /   '+(o[side]||stack[0].name),p.x,p.y-18,28,w,navy,true);
   factor=frame(p,bounds,stack).factor;
  }
 }else factor=frame(main,bounds,visible).factor;
 const x=1355,w=388;
 let y=top+34;
 if(study){
  const [west,s,e,n]=bounds,cx=(west+e)/2,cy=(s+n)/2;
  const levels=layout==='nested'?[12,4,1.6]:[2],height=levels.length===1?235:Math.min(210,115+extra/9);
  start('Locator',x,top,w,(height+38)*levels.length);
  for(const [i,k] of levels.entries()){
   const p={x,y:top+i*(height+38),width:w,height};
   const dx=Math.min(85,Math.max(levels.length===1?5:[6,1,.2][i],(e-west)*k)),dy=Math.min(75,Math.max(levels.length===1?4:[5,1,.2][i],(n-s)*k));
   const area=[Math.max(-180,cx-dx),Math.max(-85,cy-dy),Math.min(180,cx+dx),Math.min(85,cy+dy)];
   const selected=visible.find(l=>l.id&&l.id===o['loc'+i]);
   const t=frame(p,selected?.data.bounds||area,selected?[selected]:showBase?[]:visible,true);
   const [u,v]=t.project([west,n]),[r,q]=t.project([e,s]);
   ctx.save();ctx.beginPath();ctx.rect(x,p.y,w,height);ctx.clip();
   box({x:(u+r)/2-Math.max(7,(r-u)/2),y:(v+q)/2-Math.max(7,(q-v)/2),width:Math.max(14,r-u),height:Math.max(14,q-v)},'#ec552f');ctx.restore();
   text(selected?.name||(levels.length===1?'Study area locator':['Regional context','Local context','Study area'][i]),x,p.y+height+26,20,w,muted,true);
  }
  finish();y=top+levels.length*(height+38)+44;
 }
 if(layout==='stats'){
  const layer=visible.find(l=>!l.data.image&&l.mode!=='single')||visible.find(l=>!l.data.image);
  if(!layer)throw Error('Add a vector layer for the statistics chart.');
  const {entries,indexes}=styles.get(layer),counts=entries.map(()=>0);
  for(const i of indexes)counts[i]++;
  start('Chart',x,top,w,65+counts.length*36);
  text('Feature count · '+layer.name,x,y,23,w,navy,true);y+=13;
  counts.forEach((n,i)=>{
   y+=36;text(entries[i].label,x,y,19,143);
   rect(x+150,y-16,166*n/Math.max(...counts),16,entries[i].color);text(n,x+324,y,18,62);
  });finish();y+=65;
 }
 const legendTop=y-32;
 y+=20;
 const listed=visible.filter(l=>l.legend&&(!compare||l.panel==='both'||(quad?['a','b','c','d']:['a','b']).includes(l.panel)));
 const shared=new Map();
 if(compare){
  const keys=new Map();
  for(const l of [...listed]){
   if(l.panel==='both'||l.data.image||l.mode==='single')continue;
   const key=JSON.stringify([l.field,l.mode,l.opacity,l.outline,l.width,l.dash,l.marker,l.pattern,l.radius,styles.get(l).entries]);
   if(!keys.has(key)){keys.set(key,l);continue;}
   const first=keys.get(key);
   shared.set(first,[...(shared.get(first)||[first.panel]),l.panel]);
   listed.splice(listed.indexOf(l),1);
  }
 }

 const rows=listed.reduce((n,l)=>n+styles.get(l).entries.length+(styles.get(l).entries.length>1?1:0),0);
 const gap=Math.min(41,(898+extra-y)/Math.max(rows,1));
 if(gap<21)throw Error('The legend is too long. Hide some legend groups or use fewer classes.');
 start('Legend',x,legendTop,w,58+gap*rows);
 text(o.legend||'Legend',x,y-20,30,w,navy,true);
 for(const l of listed){
  const entries=styles.get(l).entries,prefix=compare&&l.panel!=='both'?(shared.get(l)||[l.panel]).sort().join('/').toUpperCase()+' · ':'';
  const groupName=shared.has(l)?l.field:l.name;
  if(entries.length>1){y+=gap;text(prefix+groupName,x,y,Math.min(22,gap*.74),w,muted,true);}
  for(const entry of entries){
   y+=gap;const cy=y-gap*.23;
   ctx.save();
   if(l.dash!=='solid')ctx.setLineDash(l.dash==='dash'?[9,5]:[2,3]);
   if(entry.kind==='LineString')line(x,cy,x+32,cy,entry.color,l.width);
   else{
    ctx.fillStyle=entry.color;ctx.strokeStyle=l.data.image?'#8093a3':l.outline;ctx.lineWidth=Math.min(4,l.width);
    ctx.beginPath();if(entry.kind==='Point')marker(x+15,cy,Math.min(14,entry.radius??8),l.marker);else ctx.rect(x+1,cy-8,29,16);
    ctx.globalAlpha=l.data.image?1:l.opacity/100;ctx.fill();ctx.globalAlpha=1;if(l.width)ctx.stroke();if(entry.kind==='Polygon')hatch(l,[x,cy-8,x+31,cy+8]);
   }
   ctx.restore();
   text((entries.length===1?prefix:'')+entry.label,x+45,y,Math.min(23,gap*.74),w-45);
  }
 }
 finish();
 ctx.save();ctx.translate(0,extra);
 const arrow=start('North',x,914,52,100);
 if(o.north==='ring'){ctx.beginPath();ctx.arc(x+22,979,24,0,Math.PI*2);ctx.strokeStyle=navy;ctx.lineWidth=2;ctx.stroke();}

 text('N',x+13,940,24,50,navy,true);
 ctx.beginPath();ctx.moveTo(x+22,949);ctx.lineTo(x+3,1009);ctx.lineTo(x+22,996);ctx.lineTo(x+41,1009);ctx.closePath();ctx.fillStyle=navy;ctx.fill();
 finish();arrow.y+=extra;
 const scale=start('Scale',x+90,918,290,112);
 const bar=M.scaleBar(factor/scale.k,227);
 const end=x+90+bar.pixels;
 if(o.scale==='blocks')for(let i=0;i<4;i++){const b={x:x+90+i*bar.pixels/4,y:922,width:bar.pixels/4,height:18};rect(b.x,b.y,b.width,b.height,i%2?'white':navy);box(b,navy);}
 else{
 line(x+90,932,end,932,navy,5);for(const a of [x+90,end])line(a,922,a,942,navy,3);
 }
 text(bar.label+'  ·  approximate',x+90,968,21,290,muted);
 text('Map by GeoKloud Consulting',x+90,1001,21,290,blue,true);
 text('Research & Intelligence Centre',x+90,1026,19,290,muted);
 finish();scale.y+=extra;
 const scenes=visible.some(l=>l.scenes),sample=visible.some(l=>l.sample);
 const source=o.source||[...new Set(visible.map(l=>l.source))].join(' · ');
 const credits=[source];
 if(sample&&!source.includes('Synthetic demonstration'))credits.push('Synthetic demonstration');
 if(scenes)credits.push('Catalogue bounds, not satellite pixels');
 if(showBase)credits.push('Natural Earth 1:50m, generalised');
 const sourceBox=start('Source',55,1090,1690,80);
 line(55,1100,1745,1100,'#cfdae4');
 text('Source: '+credits.join(' · '),55,1156,24,1690,navy,true);
 finish();sourceBox.y+=extra;ctx.restore();
 for(const item of o.notes||[]){
  start(item.key,160,260,item.w,item.h);
  ctx.strokeStyle=item.color;ctx.lineWidth=5;
  if(item.image)ctx.drawImage(item.image,160,260,item.w,item.h);
  else if(item.kind==='box')ctx.strokeRect(160,260,item.w,item.h);
  else if(item.kind==='arrow'){
   line(160,260+item.h,160+item.w,260,item.color,5);
   line(160+item.w,260,130+item.w,262,item.color,5);line(160+item.w,260,151+item.w,290,item.color,5);
  }else text(item.text,160,290,30,item.w,item.color,true);
  finish();
 }
 return {bounds,boxes,metrics,warnings,features:visible.reduce((n,l)=>n+(l.data.features?.length||0),0),scenes};
}
if(typeof module==='object')module.exports=render;else root.GKRender=render;
})(globalThis);
