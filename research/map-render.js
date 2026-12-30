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
 const layout=o.layout||'single',compare=layout==='compare',study=layout==='study';
 const publication=layout==='publication'||o.publication;
 const top=publication?45:167;
 const main={x:55,y:top,width:1260,height:(publication?1057:1017)-top};
 rect(0,0,1800,1200,'white');
 if(!publication){
  rect(0,0,1800,134,navy);
  text('GEOKLOUD CONSULTING   /   MAP STUDIO',56,45,22,990,'#98d6ff',true);
  text(title,55,107,50,1675,'white',true);
  text(compare?'COMPARISON':study?'STUDY AREA':'THEMATIC MAP',1480,45,20,260,'#98d6ff',true);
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
 const bounds=focus?.data.bounds||extent;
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
 function geometry(g,t,l,color){
  const type=g.type.replace('Multi',''),sets=g.type.startsWith('Multi')?g.coordinates:[g.coordinates];
  ctx.lineWidth=l.width;ctx.lineJoin='round';ctx.strokeStyle=type==='LineString'?color:l.outline;
  ctx.setLineDash(l.dash==='dash'?[14,9]:l.dash==='dot'?[3,6]:[]);
  for(const part of sets){
   ctx.beginPath();
   if(type==='Point')ctx.arc(...t.project(part),l.radius,0,Math.PI*2);
   else for(const ring of type==='Polygon'?part:[part]){
    ring.forEach((pt,i)=>{if(i)ctx.lineTo(...t.project(pt));else ctx.moveTo(...t.project(pt));});
    if(type==='Polygon')ctx.closePath();
   }
   if(type!=='LineString'){
    ctx.fillStyle=color;ctx.globalAlpha=l.opacity/100;ctx.fill('evenodd');ctx.globalAlpha=1;
   }
   if(l.width>0)ctx.stroke();
  }
 }
 function frame(p,b,stack,locator=false){
  const t=M.transform(b,p),taken=[];
  ctx.save();ctx.beginPath();ctx.rect(p.x,p.y,p.width,p.height);ctx.clip();
  rect(p.x,p.y,p.width,p.height,bg);backdrop(t,p);
  for(const l of [...stack].reverse()){
   ctx.save();
   if(l.data.image){
    const [w,s,e,n]=l.data.bounds,[x,y]=t.project([w,n]),[u,v]=t.project([e,s]);
    ctx.globalAlpha=l.opacity/100;ctx.drawImage(l.data.image,x,y,u-x,v-y);
   }else{
    const {entries,indexes}=styles.get(l);
    l.data.features.forEach((f,i)=>geometry(f.geometry,t,l,entries[indexes[i]].color));
   }
   ctx.restore();
  }
  if(!locator&&o.grid)grid(t,p);
  function label(point,name,size,colour,offset=0){
   if(!point||!name)return;
   const [x,y]=t.project(point);
   if(x<p.x||x>p.x+p.width||y<p.y||y>p.y+p.height)return;
   ctx.font='bold '+size+'px Arial, sans-serif';
   const width=ctx.measureText(name).width;
   if(width>p.width-18)return;
   const u=x-width/2,v=y+offset-size/2;
   if(u<p.x+6||u+width>p.x+p.width-6||v<p.y+5||v+size>p.y+p.height-6)return;
   if(taken.some(([a,b,c,d])=>u<c+6&&u+width>a-6&&v<d+4&&v+size>b-4))return;
   taken.push([u,v,u+width,v+size]);
   const rgb=parseInt(colour.slice(1),16);
   ctx.strokeStyle=((rgb>>16)*299+((rgb>>8)&255)*587+(rgb&255)*114>145000)?'#0c1e2a':'#ffffff';ctx.lineWidth=5;ctx.lineJoin='round';
   ctx.strokeText(name,u,v+size*.85);ctx.fillStyle=colour;ctx.fillText(name,u,v+size*.85);
  }
  if(!locator){
   for(const l of stack)if(l.labels&&!l.data.image){
    for(const f of l.data.features){
     if(taken.length>=100)break;
     const name=String(f.properties[l.labels]??'').trim();
     if(name){
      l.anchors??=new WeakMap();
      if(!l.anchors.has(f))l.anchors.set(f,D.anchor(f.geometry));
      label(l.anchors.get(f),name,l.font,l.ink,f.geometry.type.includes('Point')?-l.radius-18:0);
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
  for(const [i,side] of ['a','b'].entries()){
   const p={x:55+i*642,y:top+58,width:618,height:main.height-58};
   const stack=visible.filter(l=>l.panel==='both'||l.panel===side);
   if(!stack.length)throw Error('Assign at least one visible layer to each comparison frame.');
   text(side.toUpperCase()+'   /   '+(o[side]||stack[0].name),p.x,top+34,28,614,navy,true);
   factor=frame(p,bounds,stack).factor;
  }
 }else factor=frame(main,bounds,visible).factor;
 const x=1355,w=388;
 let y=top+34;
 if(study){
  const p={x,y:top,width:w,height:235};
  const [west,s,e,n]=bounds,cx=(west+e)/2,cy=(s+n)/2;
  const dx=Math.min(85,Math.max(5,(e-west)*2)),dy=Math.min(75,Math.max(4,(n-s)*2));
  const area=M.unionBounds(extent,[Math.max(-180,cx-dx),Math.max(-85,cy-dy),Math.min(180,cx+dx),Math.min(85,cy+dy)]);
  const t=frame(p,area,showBase?[]:visible,true);
  const [u,v]=t.project([west,n]),[r,q]=t.project([e,s]);
  const mark={x:(u+r)/2-Math.max(7,(r-u)/2),y:(v+q)/2-Math.max(7,(q-v)/2),width:Math.max(14,r-u),height:Math.max(14,q-v)};
  box(mark,'#ec552f');text('Study area locator',x,top+268,21,w,muted,true);y=top+327;
 }
 text(o.legend||'Legend',x,y,30,w,navy,true);y+=20;
 const listed=visible.filter(l=>l.legend);
 const rows=listed.reduce((n,l)=>n+styles.get(l).entries.length+(styles.get(l).entries.length>1?1:0),0);
 const gap=Math.min(41,(898-y)/Math.max(rows,1));
 if(gap<21)throw Error('The legend is too long. Hide some legend groups or use fewer classes.');
 for(const l of listed){
  const entries=styles.get(l).entries,prefix=compare&&l.panel!=='both'?l.panel.toUpperCase()+' · ':'';
  if(entries.length>1){y+=gap;text(prefix+l.name,x,y,Math.min(22,gap*.74),w,muted,true);}
  for(const entry of entries){
   y+=gap;const cy=y-gap*.23;
   ctx.save();
   if(l.dash!=='solid')ctx.setLineDash(l.dash==='dash'?[9,5]:[2,3]);
   if(entry.kind==='LineString')line(x,cy,x+32,cy,entry.color,l.width);
   else{
    ctx.fillStyle=entry.color;ctx.strokeStyle=l.data.image?'#8093a3':l.outline;ctx.lineWidth=Math.min(4,l.width);
    ctx.beginPath();if(entry.kind==='Point')ctx.arc(x+15,cy,8,0,Math.PI*2);else ctx.rect(x+1,cy-8,29,16);
    ctx.globalAlpha=l.data.image?1:l.opacity/100;ctx.fill();ctx.globalAlpha=1;if(l.width)ctx.stroke();
   }
   ctx.restore();
   text((entries.length===1?prefix:'')+entry.label,x+45,y,Math.min(23,gap*.74),w-45);
  }
 }
 const bar=M.scaleBar(factor,227);
 text('N',x+13,940,24,50,navy,true);
 ctx.beginPath();ctx.moveTo(x+22,949);ctx.lineTo(x+3,1009);ctx.lineTo(x+22,996);ctx.lineTo(x+41,1009);ctx.closePath();ctx.fillStyle=navy;ctx.fill();
 const end=x+90+bar.pixels;
 line(x+90,932,end,932,navy,5);for(const a of [x+90,end])line(a,922,a,942,navy,3);
 text(bar.label+'  ·  approximate',x+90,968,21,290,muted);
 text('Map by GeoKloud Consulting',x+90,1001,21,290,blue,true);
 text('Research & Intelligence Centre',x+90,1026,19,290,muted);
 const footer=publication?40:0;
 line(55,1057+footer,1745,1057+footer,'#cfdae4');
 text('Source: '+(o.source||visible.map(l=>l.source).join(' · ')),55,1098+footer,24,1690,navy,true);
 const scenes=visible.some(l=>l.scenes),sample=visible.some(l=>l.sample);
 text((scenes?'Catalogue bounds, not satellite pixels. ':'')+(sample?'Synthetic demonstration. ':'')+'WGS84 · Local equirectangular · Scale at frame centre'+(showBase?' · Natural Earth 1:50m, generalised':''),55,1140+footer,21,1690,muted);
 return {bounds,features:visible.reduce((n,l)=>n+(l.data.features?.length||0),0),scenes};
}
if(typeof module==='object')module.exports=render;else root.GKRender=render;
})(globalThis);
