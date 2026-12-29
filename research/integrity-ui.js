(function(){
'use strict';
const $=id=>document.getElementById(id),I=GKIntegrity;
let version=0,result=null,checking=null;
const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
$('limitations').textContent=I.limitations;
function download(name,text){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
function invalidate(){
 version++;result=null;checking=null;
 $('findings').hidden=true;$('waiting').hidden=false;$('entries').replaceChildren();
 $('review').disabled=false;$('stop').hidden=true;$('progress').textContent='';
}
function render(data){
 result=data;checking=null;
 $('findings').hidden=false;$('waiting').hidden=true;$('review').disabled=false;$('stop').hidden=true;
 const flagged=data.entries.filter(r=>r.flags.length).length;
 $('counts').replaceChildren();
 for(const [number,name] of [[data.entries.length,'References'],[data.citations.length,'Citation keys'],[flagged,'Flagged entries']]){
  const box=node('div','');box.append(node('strong',number),node('span',name));$('counts').append(box);
 }
 $('coverage').textContent=[I.label[data.style],data.online,data.autoNumber?'Numbers inferred from reference order':''].filter(Boolean).join(' · ');
 $('unmatched').textContent=!data.citations.length?'No citations recognised. Check the selected style and extraction.':data.missing.length?'Missing entries for '+data.missing.join(', '):'No unmatched citation keys detected.';
 const list=$('entries');list.replaceChildren();
 for(const r of data.entries){
  const card=node('details','');
  card.append(node('summary','Entry '+r.line+' · '+(r.flags[0]||r.lookup||r.doi||'No DOI detected')));
  card.append(node('p',r.raw));
  for(const flag of r.flags){const p=node('p',flag);p.className='warning';card.append(p);}
  if(r.lookup)card.append(node('p',r.lookup));
  if(r.doi){
   const a=node('a','Open DOI ↗');a.href='https://doi.org/'+r.doi.split('/').map(encodeURIComponent).join('/');
   a.target='_blank';a.rel='noopener noreferrer';card.append(a);
  }
  if(r.suggestion){
   const label=node('label',''),box=document.createElement('input');box.type='checkbox';
   box.onchange=()=>{r.accepted=box.checked;};
   label.append(box,node('span','Use suggested reference — '+r.suggestion));card.append(label);
  }
  list.append(card);
 }
 $('progress').textContent='Review ready. Check the flagged references before exporting.';
 $('review-title').focus();
}
function populate(text){
 const {body,refs}=I.split(text);
 if(!body.trim())throw Error('No manuscript text found. Use a searchable document or paste the text.');
 if(body.length>600000||refs.length>300000)throw Error('Document too long. Review a shorter section.');
 $('body').value=body;$('refs').value=refs;
 return refs?'Bibliography extracted. Check entry breaks.':'No references heading detected. Paste the bibliography below.';
}
$('review-form').oninput=e=>{
 if($('review').disabled&&!checking&&e.target!==$('manuscript'))$('import-note').textContent='Reading cancelled. Select the document again or paste your text.';
 invalidate();
};
$('review-form').onreset=()=>{
 invalidate();$('import-note').textContent='Choose a document or paste the text.';$('import-note').classList.remove('error');
};
$('manuscript').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 invalidate();const current=version;
 const note=$('import-note');note.classList.remove('error');note.textContent='Opening document…';
 $('review').disabled=true;$('body').value='';$('refs').value='';
 try{
  const doc=await GKManuscript.extract(file,msg=>{if(version===current)note.textContent=msg;});
  if(version!==current)return;
  note.textContent=populate(doc.text)+' '+doc.note;
 }catch(err){
  if(version!==current)return;
  note.classList.add('error');note.textContent='Import failed. '+err.message+' You can paste the text below.';
  $('manuscript').value='';
 }finally{if(version===current)$('review').disabled=false;}
};
$('review-form').onsubmit=async e=>{
 e.preventDefault();invalidate();const current=version;
 try{
  if(!$('refs').value.trim())populate($('body').value);
  const data=I.audit($('body').value,$('refs').value,$('style-choice').value);
  if($('online').checked){
   checking=data;$('stop').hidden=false;$('review').disabled=true;
   await I.verify(data,undefined,(i,n)=>{$('progress').textContent='Checking DOI '+i+' of '+n+'…';},()=>version===current);
  }
  if(current===version)render(data);
 }catch(err){
  if(current===version){invalidate();$('progress').textContent=err.message;$('text-panel').open=true;}
 }
};
$('stop').onclick=()=>{
 if(!checking)return;
 version++;checking.online='Online review stopped · remaining DOIs unchecked';render(checking);
};
$('report-save').onclick=()=>{if(result)download('GeoKloud-integrity-report.txt',I.report(result));};
$('refs-save').onclick=()=>{if(result)download('GeoKloud-references.txt',I.bibliography(result));};
})();
