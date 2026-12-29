(function(root){
'use strict';
function wordText(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported document markup.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 const paragraphs=Array.from(doc.getElementsByTagNameNS('*','p'));
 if(doc.querySelector('parsererror')||!paragraphs.length)throw Error('Could not read the Word document.');
 return paragraphs.map(p=>Array.from(p.getElementsByTagNameNS('*','t'),t=>t.textContent).join('')).join('\n');
}
function pageText(items){
 let output='',last;
 for(const item of items){
  if(typeof item.str!=='string')continue;
  if(last&&!last.hasEOL){
   const dy=Math.abs(item.transform[5]-last.transform[5]);
   if(dy>Math.max(3,Math.abs(last.height)*.65))output+='\n';
   else if(item.transform[4]-last.transform[4]-last.width>1)output+=' ';
  }
  output+=item.str+(item.hasEOL?'\n':'');last=item;
 }
 return output;
}
async function extract(file,progress){
 if(file.size>20*1024*1024)throw Error('Choose a file under 20 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(/\.docx$/i.test(file.name)){
  const {unzipSync,strFromU8}=await import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js');
  let seen=false;
  const files=unzipSync(bytes,{filter:item=>{
   if(item.name!=='word/document.xml')return false;
   if(seen||item.originalSize>12*1024*1024)throw Error('Word content is too large or malformed.');
   seen=true;return true;
  }});
  if(!seen)throw Error('Choose an unencrypted Word .docx file.');
  return {text:wordText(strFromU8(files['word/document.xml'])),note:'Check numbering, hyperlinks, tables and notes. Word list numbers and footnotes may be omitted.'};
 }
 if(!/\.pdf$/i.test(file.name))throw Error('Choose a Word .docx or text-based PDF, or paste the text.');
 const pdf=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/build/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/build/pdf.worker.min.mjs';
 const task=pdf.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true});
 try{
  const doc=await task.promise;
  if(doc.numPages>300)throw Error('Split the PDF into at most 300 pages.');
  let text='',empty=0;
  for(let i=1;i<=doc.numPages;i++){
   progress('Reading page '+i+' of '+doc.numPages+'…');
   const page=await doc.getPage(i);
   const content=pageText((await page.getTextContent()).items);
   if(!content.trim())empty++;
   text+=content+'\n';page.cleanup();
   if(text.length>900000)throw Error('Please review a shorter document.');
  }
  return {text,note:(empty?empty+' page(s) had no readable text. ':'')+'Check column order, wrapped references and page headers.'};
 }finally{await task.destroy();}
}
if(typeof module==='object')module.exports={pageText,extract};else root.GKManuscript={extract};
})(globalThis);
