(function(root){
'use strict';
function paper(size,orientation,dpi,w,h,margin){
 let [width,height]=({A0:[1189,841],A1:[841,594],A2:[594,420],A3:[420,297],A4:[297,210],A5:[210,148],screen:[300,200]})[size]||[w,h];
 if(width<40||height<40||width>2000||height>2000||![width,height,dpi,margin].every(Number.isFinite)||margin<0||margin>=Math.min(width,height)/3)throw Error('Choose 40–2,000 mm sides and margins below one third of the short edge.');
 if((orientation==='portrait')!==(width<height))[width,height]=[height,width];
 const unit=Math.min((width-2*margin)/1800,(height-2*margin)/1200),H=(height-2*margin)/unit;
 return {width,height,H,unit,left:(width-1800*unit)/2,margin,px:Math.round(width*dpi/25.4),py:Math.round(height*dpi/25.4)};
}
function density(input,mime,dpi){
 const d=new Uint8Array(input);
 if(mime==='image/jpeg'){
  if(String.fromCharCode(...d.slice(6,10))==='JFIF'){
   d[13]=1;d[14]=d[16]=dpi>>8;d[15]=d[17]=dpi&255;
  }
  return d;
 }
 const chunk=new Uint8Array(21),v=new DataView(chunk.buffer);
 v.setUint32(0,9);chunk.set([112,72,89,115],4);v.setUint32(8,Math.round(dpi/.0254));v.setUint32(12,Math.round(dpi/.0254));chunk[16]=1;
 let crc=-1;
 for(const b of chunk.slice(4,17)){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 v.setUint32(17,~crc);
 const parts=[d.slice(0,33),chunk];
 for(let pos=33;pos+12<=d.length;){
  const end=pos+12+new DataView(d.buffer,d.byteOffset+pos,4).getUint32(0);
  if(String.fromCharCode(...d.slice(pos+4,pos+8))!=='pHYs')parts.push(d.slice(pos,end));
  pos=end;
 }
 return new Blob(parts,{type:mime});
}
// One JPEG XObject with a physical PDF MediaBox. Offsets count bytes.
function pdf(jpg,width,height,px,py){
 const W=(width*72/25.4).toFixed(3),H=(height*72/25.4).toFixed(3);
 const cmd='q '+W+' 0 0 '+H+' 0 0 cm /Map Do Q',parts=['%PDF-1.4\n'],offsets=[];
 let offset=parts[0].length;
 function obj(...a){
  offsets.push(offset);
  for(const p of [offsets.length+' 0 obj\n',...a,'\nendobj\n']){parts.push(p);offset+=p.length;}
 }
 obj('<< /Type /Catalog /Pages 2 0 R >>');
 obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
 obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>');
 obj('<< /Type /XObject /Subtype /Image /Width '+px+' /Height '+py+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
 obj('<< /Length '+cmd.length+' >>\nstream\n'+cmd+'\nendstream');
 parts.push('xref\n0 6\n0000000000 65535 f \n'+offsets.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'});
}
// Record Map Studio's canvas primitives as editable SVG geometry.
function svg(measure,p,paint){
 const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
 const out=[],stack=[];let path='',id=0;
 const attr=(kind)=>kind==='fill'?'fill="'+xml(c.fillStyle)+'" fill-rule="evenodd"':'fill="none" stroke="'+xml(c.strokeStyle)+'" stroke-width="'+c.lineWidth+'" stroke-linejoin="round" stroke-dasharray="'+c.dash+'"';
 function add(tag,attrs,body=''){
  out.push('<'+tag+' transform="'+xml(c.transform)+'" opacity="'+c.globalAlpha+'" '+attrs+'>'+body+'</'+tag+'>');
 }
 function label(kind,s,x,y,max){
  const match=c.font.match(/(\d+(?:\.\d+)?)px (.+)/);
  add('text',attr(kind)+' x="'+x+'" y="'+y+'" font-size="'+match[1]+'" font-family="'+xml(match[2])+'" font-weight="'+(c.font.startsWith('bold')?'bold':'normal')+'"'+(max&&c.measureText(s).width>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':''),xml(s));
 }
 const c={transform:'',globalAlpha:1,dash:'none',lineWidth:1,clips:0,
  save(){stack.push({...c});},restore(){const old=stack.pop();out.push('</g>'.repeat(c.clips-old.clips));Object.assign(c,old);},
  translate(x,y){c.transform+=' translate('+x+' '+y+')';},scale(x,y){c.transform+=' scale('+x+' '+y+')';},rotate(a){c.transform+=' rotate('+a*180/Math.PI+')';},
  beginPath(){path='';},moveTo(x,y){path+='M'+x+' '+y;},lineTo(x,y){path+='L'+x+' '+y;},closePath(){path+='Z';},
  arc(x,y,r){path+='M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z';},
  rect(x,y,w,h){path+='M'+x+' '+y+'h'+w+'v'+h+'h'+(-w)+'Z';},
  fill(){add('path',attr('fill')+' d="'+path+'"');},stroke(){add('path',attr('stroke')+' d="'+path+'"');},
  clip(){id++;c.clips++;out.push('<defs><clipPath id="c'+id+'"><path transform="'+c.transform+'" clip-rule="evenodd" d="'+path+'"/></clipPath></defs><g clip-path="url(#c'+id+')">');},
  setLineDash(a){c.dash=a.join(' ')||'none';},
  fillRect(...a){const d=path;c.beginPath();c.rect(...a);c.fill();path=d;},strokeRect(...a){const d=path;c.beginPath();c.rect(...a);c.stroke();path=d;},
  fillText(...a){label('fill',...a);},strokeText(...a){label('stroke',...a);},
  measureText(s){measure.font=c.font;return measure.measureText(s);},
  drawImage(img,x,y,w,h){add('image','x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" href="'+xml(img.toDataURL('image/png'))+'"');}
 };
 paint(c);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+p.width+'mm" height="'+p.height+'mm" viewBox="0 0 '+p.width+' '+p.height+'"><g transform="translate('+p.left+' '+p.margin+') scale('+p.unit+')">'+out.join('')+'</g></svg>';
}
const api={paper,pdf,svg,density};
if(typeof module==='object')module.exports=api;else root.GKOutput=api;
})(globalThis);
