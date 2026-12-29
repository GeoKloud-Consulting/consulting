(function(){
'use strict';
const $=id=>document.getElementById(id),S=GKSuite;
const element=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
function link(title,url){
 const a=element('a',title);a.href=url;
 if(url.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';}
 return a;
}
function save(name,text){
 const a=element('a','Download');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function showData(parent,kind){
 parent.replaceChildren();
 for(const [label,title,url,tags] of S.datasets){
   if(kind&&kind!=='all'&&!tags.split(' ').includes(kind))continue;
   const row=element('div','');row.append(element('strong',label),link(title+' ↗',url));parent.append(row);
 }
}
if($('service-request')){
 const service=new URLSearchParams(location.search).get('quote');
 if(Object.hasOwn(S.services,service)){
   const [name,area,scope]=S.services[service];
   $('service-request').textContent='Quote request · '+name;
   $('enquiry-service').value=area;
   if(!$('project').value)$('project').value='Please quote for '+name.toLowerCase()+'.\n\n'+scope+': \n\nPreferred deadline: \nBudget range (optional): ';
 }
}
if($('data-list')){
 const update=()=>showData($('data-list'),$('theme').value);
 $('theme').onchange=update;update();
}
if($('audit-form')){
 $('audit-form').onsubmit=e=>{
   e.preventDefault();$('report-save').hidden=true;
   try{
     $('report').textContent=S.checkCitations($('body').value,$('refs').value);
     $('report-save').hidden=false;
   }catch(error){$('report').textContent=error.message;}
 };
 $('report-save').onclick=()=>save('citation-check.txt',$('report').textContent);
 $('audit-form').oninput=()=>{$('report-save').hidden=true;$('report').textContent='';};
}
if($('code-form')){
 const refresh=()=>{
   $('gee-settings').hidden=$('target').value!=='gee';
   try{
    $('code').textContent=S.script($('target').value,$('metric').value,$('box').value,$('start').value,$('end').value);
    $('code-save').disabled=false;
   }catch(error){$('code').textContent=error.message;$('code-save').disabled=true;}
 };
 $('code-form').oninput=refresh;$('code-form').onsubmit=e=>{e.preventDefault();refresh();};refresh();
 $('code-save').onclick=()=>save($('metric').value+'-'+$('target').value+($('target').value==='gee'?'.js':'.py'),$('code').textContent);
}
if($('discover')){
 $('discover').onsubmit=async e=>{
   e.preventDefault();
   const topic=$('topic').value.trim(),kind=$('focus').value;
   if(!topic)return;
   const methods=GKResearch.makePlan({question:topic,focus:kind,area:'Study area',period:'Study period',deliverable:'Report'});
   $('steps').replaceChildren(...methods.steps.concat(methods.checks).map(x=>element('li',x)));
   showData($('related'),kind==='literature'?'all':kind);
   $('results').replaceChildren();$('results-note').textContent='Searching Crossref…';$('search').disabled=true;
   const records=[];
   $('save-search').hidden=true;
   try{
     const url=new URL('https://api.crossref.org/works');url.searchParams.set('query.bibliographic',topic);url.searchParams.set('rows','12');
     const r=await fetch(url,{signal:AbortSignal.timeout(15000),credentials:'omit',referrerPolicy:'no-referrer'});
     if(!r.ok)throw Error();
     for(const row of (await r.json()).message.items){
       let doi;try{doi=GKResearch.normalizeDoi(row.DOI);}catch{continue;}
       if(!row.title?.[0]||records.some(x=>x.doi===doi))continue;
       const year=row.published?.['date-parts']?.[0]?.[0]||'Undated';
       const title=row.title[0],url='https://doi.org/'+doi;
       records.push({title,year,doi,url});
       const li=element('li','');li.append(link(title+' ('+year+')',url));$('results').append(li);
     }
     $('results-note').textContent=records.length+' publication records. Check the original articles before citing them.';
   }catch{$('results-note').textContent='Crossref unavailable. The methods and dataset suggestions are still available.';}
   finally{
    $('search').disabled=false;$('save-search').hidden=false;
    $('save-search').onclick=()=>save('research-discovery.json',JSON.stringify({topic,kind,records,methods:methods.steps,checks:methods.checks,datasets:S.datasets.filter(d=>kind==='literature'||d[3].split(' ').includes(kind))},null,2));
   }
 };
}
if($('indicators')){
 let version=0;
 function reset(){
   version++;$('bars').replaceChildren();$('summary').textContent='';$('csv-save').hidden=true;
 }
 function render(){
   reset();
   const kind=$('indicator').value;
   try{
     const data=S.series($('observations').value,kind);
     const max=Math.max(...data.map(x=>Math.abs(x[1])),0.0001);
     const highest=data.reduce((a,b)=>a[1]>=b[1]?a:b);
     $('summary').textContent='Highest value · '+highest[0]+' · '+highest[1]+' '+S.units[kind];
     for(const [label,n] of data){
       const row=element('div',''),track=element('div',''),bar=element('div','');
       track.className='scale';bar.className='bar';
       bar.style.width=Math.abs(n)*50/max+'%';bar.style.marginLeft=(n<0?50+n*50/max:50)+'%';
       if(n<0)bar.style.background='#a45323';
       track.append(bar);row.append(element('span',label+' · '+n),track);$('bars').append(row);
     }
     $('csv-save').hidden=false;
     $('csv-save').onclick=()=>save(kind+'.csv','label,value\n'+data.map(([l,n])=>'"'+l.replace(/"/g,'""').replace(/^[=+@-]/,"'$&")+'",'+n).join('\n'));
   }catch(error){$('summary').textContent=error.message;}
 }
 const switchKind=()=>{
   reset();$('observations').value='';$('rain-fields').hidden=$('indicator').value!=='rainfall';
   $('unit').textContent=S.units[$('indicator').value];showData($('related'),$('indicator').value);
 };
 $('indicator').onchange=switchKind;switchKind();
 $('observations').oninput=reset;
 $('indicators').onsubmit=e=>{e.preventDefault();render();};
 $('rain-fetch').onclick=async()=>{
   reset();const current=version;
   try{
     const url=S.rainfall($('lat').value,$('lon').value,$('start').value,$('end').value);
     $('summary').textContent='Loading daily rainfall…';
     const r=await fetch(url,{signal:AbortSignal.timeout(18000),credentials:'omit'});
     if(!r.ok)throw Error('NASA POWER unavailable. Paste your observations below.');
     const json=await r.json();
     if(current!==version)return;
     const data=Object.entries(json.properties?.parameter?.PRECTOTCORR||{}).filter(([k,n])=>/^\d{8}$/.test(k)&&Number.isFinite(n)&&n>=0).sort();
     if(!data.length||data.length>100)throw Error('Choose a period with 1–100 available days.');
     $('observations').value=data.map(row=>row.join(',')).join('\n');render();
     $('summary').textContent+=' · NASA POWER · '+data.length+' valid days. Missing days omitted.';
   }catch(error){if(current===version)$('summary').textContent=error.message;}
 };
 $('rain-fields').oninput=()=>{reset();$('observations').value='';};
}
})();
