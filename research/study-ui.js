(function(){
'use strict';
const $=id=>document.getElementById('study-'+id);
let run;
function links(id,rows){
 $(id).replaceChildren(...rows.map(([label,url])=>{
   const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';
   const li=document.createElement('li');li.append(a);return li;
 }));
}
function review(){
 $('review').textContent=!$('text').value.trim()?'No manuscript to check.':Study.audit($('text').value,run.refs).join('\n');
 $('export').textContent=$('text').value.trim()?'Download research package (.zip)':'Download evidence package (.zip)';
}
$('text').oninput=review;
$('export').onclick=()=>{
 const bytes=StudyExport.pack(run,$('text').value,Study);
 const a=document.createElement('a');a.download='GeoKloud-research.zip';a.href=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('example').onclick=()=>{$('query').value='Write a paper on recent flooding in Nigeria and its displacement impacts.';};
$('form').onsubmit=async e=>{
 e.preventDefault();
 if($('start').disabled)return;
 const q=$('query').value.trim();if(!q)return;
 if($('text').value&&!confirm('Replace the current study? Download your edits first.'))return;
 $('start').disabled=true;$('output').hidden=true;$('status').textContent='Searching for published evidence and available data…';
 try{
   run=await Study.collect(q);
   if(!run.refs.length)throw Error('No usable abstracts found. Try more specific search terms or use the manual workspace below.');
   let draft='';
   {
     try{
       const health=await fetch('/api/research/health',{signal:AbortSignal.timeout(8000)});
       const engine=health.ok?await health.json():{};
       if(engine.ready){
         $('status').textContent='Drafting from the retrieved evidence…';
         const response=await fetch('/api/research/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Study.input(run)),signal:AbortSignal.timeout(250000)});
         if(!response.ok){run.log.push((await response.json()).error||'Drafting unavailable.');throw Error();}
         const result=await response.json();
         if(!result.draft?.trim())throw Error();
         draft=result.draft;run.mode=(engine.provider==='Cloudflare'?'Cloudflare AI draft · ':'Local AI draft · ')+result.model;run.log.push(...result.warnings);
       }
     }catch{run.log.push('No generated draft was returned.');}
   }
   if(!draft){
     run.mode='Evidence package ready. No AI manuscript was generated.';
     draft='';
   }
   $('text').value=draft;
   $('status').textContent=run.mode;
   $('notes').textContent=run.log.join('\n');
   links('refs',run.refs.map((r,i)=>['[R'+(i+1)+'] '+r.title,r.url]));
   links('files',[...run.links,...run.assets.map(a=>[a.date.slice(0,10)+' · '+a.scene+' · '+a.band,a.url])]);
   $('data').hidden=!run.links.length&&!run.assets.length;
   $('output').hidden=false;review();
 }catch(err){$('status').textContent=err.message;}
 finally{$('start').disabled=false;}
};
})();
