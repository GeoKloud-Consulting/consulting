(function(root){
'use strict';
const enc=new TextEncoder();
function zip(files){
 const chunks=[],directory=[];
 let offset=0,size=0;
 function header(...fields){
   const bytes=new Uint8Array(fields.reduce((n,v)=>n+(Array.isArray(v)?4:2),0)),view=new DataView(bytes.buffer);
   let i=0;
   for(const v of fields){if(Array.isArray(v)){view.setUint32(i,v[0],true);i+=4;}else{view.setUint16(i,v,true);i+=2;}}
   return bytes;
 }
 for(const [name,value] of Object.entries(files)){
   const key=enc.encode(name),data=typeof value==='string'?enc.encode(value):value;
   let crc=-1;
   for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
   const common=[20,2048,0,0,33,[~crc],[data.length],[data.length],key.length,0];
   const local=header([0x04034b50],...common);
   const central=header([0x02014b50],20,...common,0,0,0,[0],[offset]);
   chunks.push(local,key,data);directory.push(central,key);
   size+=central.length+key.length;offset+=local.length+key.length+data.length;
 }
 const count=directory.length/2;
 const end=header([0x06054b50],0,0,count,count,[size],[offset],0);
 const result=new Uint8Array(offset+size+end.length);
 let i=0;for(const chunk of [...chunks,...directory,end]){result.set(chunk,i);i+=chunk.length;}
 return result;
}
function docx(s){
 const xml=s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const paragraphs=xml.split('\n').filter(Boolean).map(line=>{
   const heading=line.startsWith('#');
   return '<w:p><w:pPr><w:spacing w:after="180" w:line="310"/></w:pPr><w:r><w:rPr>'+(heading?'<w:b/><w:color w:val="113961"/>':'')+'<w:sz w:val="'+(heading?(line.startsWith('##')?28:36):23)+'"/></w:rPr><w:t>'+line.replace(/^#+\s*/,'')+'</w:t></w:r></w:p>';
 }).join('');
 return zip({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paragraphs+'</w:body></w:document>'
 });
}
function csv(rows){return rows.map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replace(/"/g,'""')+'"').join(',')).join('\r\n');}
function pack(run,draft,study){
 const register=run.refs.map((r,i)=>'[R'+(i+1)+'] '+r.title+' '+r.url);
 const paper=draft+'\n\n## Source register\n'+register.join('\n')+'\n\nDraft for review · '+run.mode;
 const files={'paper.docx':docx(paper),'paper.md':paper,
 'review.txt':[run.mode,...run.log,...study.audit(draft,run.refs),'Check all claims against original documents. Search: '+run.url].join('\n'),
 'sources.csv':csv([['ID','Title','URL','Evidence type'],...run.refs.map((r,i)=>['R'+(i+1),r.title,r.url,r.kind])]),
 'downloads.csv':csv([['Dataset or scene','Date','Band','Cloud %','Link'],...run.links.map(([k,url])=>[k,'','','',url]),...run.assets.map(a=>[a.scene,a.date,a.band,a.cloud,a.url])])};
 if(!draft.trim()){
   delete files['paper.docx'];
   delete files['paper.md'];
   files['review.txt']=[run.mode,...run.log,'No manuscript checked. Search: '+run.url].join('\n');
 }
 if(run.flood){
   const s=study.snapshot;
   files['impact.csv']=csv([['Date','Affected','Displaced','States','LGAs','Source'],[s.asOf,s.affected,s.displaced,s.states,s.lgas,'R1']]);
   files['reproduce.py']="import csv, pathlib\nwith pathlib.Path(__file__).with_name('impact.csv').open() as f:\n    r = next(csv.DictReader(f))\n    print(round(100 * int(r['Displaced']) / int(r['Affected']), 1), '%')\n";
 }
 return zip(files);
}
if(typeof module==='object')module.exports={pack,zip};else root.StudyExport={pack,zip};
})(globalThis);
