(function(root){
'use strict';
const zip=(typeof module==='object'?require('./study-export.js'):root.StudyExport).zip;
// Show physical modelling and impact evidence in parallel before the spatial overlay.
function floodChart(canvas,d){
 const split=d.impacts.length>0,count=Math.max(d.hazard.length,d.impacts.length);
 const start=390,end=start+count*130-30,merge=end+90;
 canvas.width=1400;canvas.height=merge+d.finish.length*122+22;
 const c=canvas.getContext('2d');
 const navy='#071b35',blue='#164f80',teal='#096477',line='#3586ac';
 function rect(x,y,w,h,colour){c.fillStyle=colour;c.fillRect(x,y,w,h);}
 function label(text,x,y,width,size,colour,bold=true){
  c.fillStyle=colour;c.font=(bold?'bold ':'')+size+'px Arial';c.textAlign='center';
  c.fillText(text,x,y,width);
 }
 function arrow(x,y,to){
  rect(x-3,y,6,to-y-11,line);
  c.fillStyle=line;c.beginPath();c.moveTo(x-12,to-15);c.lineTo(x+12,to-15);c.lineTo(x,to);c.fill();
 }
 function bar(text,y,colour){
  rect(62,y,1276,88,colour);label(text,700,y+56,1210,36,'white');
 }
 rect(0,0,canvas.width,canvas.height,'#f3f8fc');
 label('GEOKLOUD CONSULTING     /     PROPOSED WORKFLOW',700,47,1230,25,blue);
 label(d.title,700,114,1250,54,navy);
 const scope=d.scope.length>88?d.scope.slice(0,85)+'…':d.scope;
 label(scope,700,163,1250,30,blue,false);
 bar('Define flood sources, study boundaries and scenarios',196,navy);
 const xs=split?[370,1030]:[700];
 rect(697,284,6,31,line);
 if(split)rect(370,310,660,5,line);
 for(const [index,x] of xs.entries()){
  const nodes=index?d.impacts:d.hazard,colour=index?teal:blue,width=split?616:1276;
  label(index?'PEOPLE AND ASSETS':'HYDROLOGY AND HAZARD',x,362,width,25,colour);
  const gap=(end-start-100)/(nodes.length-1);
  nodes.forEach((text,i)=>{
   const y=start+i*gap;
   rect(x-width/2,y,width,100,'white');rect(x-width/2,y,8,100,colour);
   label(text,x,y+61,width-42,32,colour);
   if(i+1<nodes.length)arrow(x,y+100,y+gap);
  });
  rect(x-3,end,6,42,line);
 }
 if(split)rect(370,end+37,660,5,line);
 arrow(700,end+38,merge);
 d.finish.forEach((text,i)=>{
  const y=merge+i*122;
  bar(text,y,i===d.finish.length-1?navy:blue);
  if(i+1<d.finish.length)arrow(700,y+88,y+122);
 });
 return canvas;
}
function chart(canvas,flow,diagram){
 if(diagram)return floodChart(canvas,diagram);
 canvas.width=1200;canvas.height=120+flow.length*130;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#f2f7fc';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.font='bold 28px Arial';ctx.fillStyle='#114675';
 ctx.fillText('GeoKloud Consulting     /     Research workflow',60,62);
 flow.forEach((text,i)=>{
  const y=100+130*i;
  ctx.fillStyle=i===0||i===flow.length-1?'#071b35':'#164f80';ctx.fillRect(60,y,1080,86);
  ctx.fillStyle='#a9dcff';ctx.font='bold 32px Arial';ctx.fillText(String(i+1).padStart(2,'0'),92,y+55);
  ctx.fillStyle='white';ctx.font='bold 35px Arial';ctx.fillText(text,180,y+55,930);
  if(i===flow.length-1)return;
  ctx.fillStyle='#1784bb';ctx.fillRect(596,y+86,8,24);
  ctx.beginPath();ctx.moveTo(582,y+108);ctx.lineTo(618,y+108);ctx.lineTo(600,y+127);ctx.fill();
 });
 return canvas;
}
function bytes(canvas,type){
 const str=atob(canvas.toDataURL('image/'+type,.92).split(',')[1]);
 return Uint8Array.from(str,c=>c.charCodeAt(0));
}
function xml(text){
 return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
function word(title,sections,diagram){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships';
 function para(text,size=22,colour='243C51',bold=false){
  return text.split('\n').map(line=>'<w:p><w:pPr>'+(bold?'<w:keepNext/>':'')+'<w:spacing w:before="'+(bold?220:0)+'" w:after="132"/></w:pPr><w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:color w:val="'+colour+'"/><w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>').join('');
 }
 const ratio=Math.min(5400000/diagram.width,7500000/diagram.height);
 const dims='cx="'+Math.round(diagram.width*ratio)+'" cy="'+Math.round(diagram.height*ratio)+'"';
 const image='<w:p><w:r><w:drawing><wp:inline><wp:extent '+dims+'/><wp:docPr id="1" name="Research workflow"/><a:graphic><a:graphicData uri="'+ns+'drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="2" name="workflow.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="flow"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext '+dims+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
 const content=para('GEOKLOUD CONSULTING     /     DRAFT RESEARCH PLAN',20,'196492',true)+para(title,38,'071B35',true)+
  sections.map(([label,items],i)=>para(label,28,'104A76',true)+(i===6?image:items.map(t=>para(t)).join(''))).join('');
 return zip({
  '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="doc" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/_rels/document.xml.rels':'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="flow" Type="'+rel+'/image" Target="media/workflow.png"/></Relationships>',
  'word/media/workflow.png':bytes(diagram,'png'),
  'word/document.xml':'<w:document xmlns:w="'+ns+'wordprocessingml/2006/main" xmlns:r="'+rel+'" xmlns:wp="'+ns+'drawingml/2006/wordprocessingDrawing" xmlns:a="'+ns+'drawingml/2006/main" xmlns:pic="'+ns+'drawingml/2006/picture"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:bottom="1200" w:left="1250" w:right="1250" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>'
 });
}
// Raster pages preserve Unicode and layout without downloading fonts or sending text to a service.
function pdf(title,sections,diagram,canvas){
 canvas.width=1240;canvas.height=1754;
 const ctx=canvas.getContext('2d'),pages=[];
 let y;
 function start(){
  ctx.fillStyle='white';ctx.fillRect(0,0,1240,1754);
  ctx.fillStyle='#114675';ctx.font='bold 23px Arial';ctx.fillText('GEOKLOUD CONSULTING     /     RESEARCH & INTELLIGENCE CENTRE',86,84);
  ctx.fillRect(86,110,1068,3);ctx.font='22px Arial';ctx.fillText('Draft research plan',86,1680);ctx.fillText(String(pages.length+1).padStart(2,'0'),1112,1680);
  y=156;
 }
 function next(){pages.push(bytes(canvas,'jpeg'));start();}
 function paragraph(text,size=26,bold=false){
  const font=(bold?'bold ':'')+size+'px Arial',height=Math.ceil(size*1.4);
  ctx.font=font;
  const lines=[];
  for(const part of text.split('\n')){
   let line='';
   for(let word of part.split(/\s+/)){
    const joined=line?line+' '+word:word;
    if(ctx.measureText(joined).width<=1068){line=joined;continue;}
    if(line)lines.push(line);
    line='';
    for(const ch of word){
     if(ctx.measureText(line+ch).width>1068){lines.push(line);line='';}
     line+=ch;
    }
   }
   lines.push(line);
  }
  if(y+height*Math.min(lines.length,3)+(bold?90:0)>1610)next();
  if(bold)y+=12;
  for(const line of lines){
   if(y+height>1610)next();
   ctx.font=font;ctx.fillStyle=bold?'#0c497b':'#20354a';ctx.fillText(line,86,y+size);y+=height;
  }
  y+=16;
 }
 start();paragraph(title,44,true);
 sections.forEach(([label,items],i)=>{
  if(i===6){
   const scale=Math.min(1068/diagram.width,1280/diagram.height),w=scale*diagram.width,h=scale*diagram.height;
   if(y+h+110>1610)next();
   paragraph(label,33,true);ctx.drawImage(diagram,(1240-w)/2,y,w,h);y+=h+18;
  }else{paragraph(label,33,true);items.forEach(t=>paragraph(t));}
 });
 pages.push(bytes(canvas,'jpeg'));
 return pdfPages(pages);
}
function pdfPages(pages){
 const encoder=new TextEncoder(),parts=[],offsets=[0];
 let length=0;
 function write(chunk){
  const data=typeof chunk==='string'?encoder.encode(chunk):chunk;
  parts.push(data);length+=data.length;
 }
 function object(id,...body){
  offsets[id]=length;write(id+' 0 obj\n');body.forEach(write);write('\nendobj\n');
 }
 write('%PDF-1.4\n');
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');
 object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((jpg,i)=>{
  const id=3+i*3,ops='q 595 0 0 842 0 0 cm /PageImage Do Q';
  object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
  object(id+1,'<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n',jpg,'\nendstream');
  object(id+2,'<< /Length '+ops.length+' >>\nstream\n'+ops+'\nendstream');
 });
 const xref=length;
 write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 offsets.slice(1).forEach(n=>write(String(n).padStart(10,'0')+' 00000 n \n'));
 write('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+xref+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'});
}
const api={chart,word,pdf,bytes};
if(typeof module==='object')module.exports=api;else root.GKBriefExport=api;
})(globalThis);
