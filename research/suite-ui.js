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
 const W=GKWorkflows,metric=$('metric');
 for(const b of W.bands)for(const id of ['first-band','second-band'])$(id).add(new Option(b,b));
 $('first-band').value='B8';$('second-band').value='B4';
 function populate(){
  const previous=metric.value,groups=new Map();
  metric.replaceChildren();
  for(const [id,d] of Object.entries(W.catalogue)){
   if(d.geeOnly&&$('target').value!=='gee')continue;
   if(!groups.has(d.group)){
    const g=document.createElement('optgroup');g.label=d.group;groups.set(d.group,g);metric.append(g);
   }
   groups.get(d.group).append(new Option((d.top&&id!=='CUSTOM'?id+' · ':'')+d.name,id));
  }
  if([...metric.options].some(o=>o.value===previous))metric.value=previous;
 }
 function refresh(){
  const target=$('target').value,id=metric.value,pair=[$('first-band').value,$('second-band').value];
  $('gee-settings').hidden=target!=='gee';
  $('date-controls').hidden=!!W.catalogue[id].terrain;
  $('custom-pair').hidden=id!=='CUSTOM';
  for(const name of ['copy-note','hint','formula','requirements'])$(name).textContent='';
  try{
   const info=W.describe(id,pair);
   $('formula').textContent=info.formula||info.name;
   $('hint').textContent=info.help||'';
   $('requirements').textContent=target==='gee'?
    info.terrain?'SRTM elevation · 30 m':info.geeOnly?'Earth Engine only':'Sentinel-2 · '+info.inputs.join(', ')+' · '+info.scale+' m median composite':
    (target==='python'?'Files in your working folder: ':'Load local QGIS layers named ')+(info.inputs||['DEM']).map(b=>b+(target==='python'?'.tif':'')).join(', ')+'. '+
    (info.terrain?'Use a projected DEM with horizontal and vertical units in metres.':'Align single-band GeoTIFFs at '+info.scale+' m. Mask clouds and use reflectance fractions, e.g. 0.25 for 25%.');
   $('code').textContent=S.script(target,id,$('box').value,$('start').value,$('end').value,pair);
   $('code-copy').disabled=$('code-save').disabled=false;
  }catch(error){$('code').textContent=error.message;$('code-copy').disabled=$('code-save').disabled=true;}
  $('code').scrollTop=0;
 }
 $('target').oninput=populate;
 $('code-form').oninput=refresh;$('code-form').onsubmit=e=>{e.preventDefault();refresh();};populate();refresh();
 $('code-save').onclick=()=>save(metric.value+'-'+$('target').value+($('target').value==='gee'?'.js':'.py'),$('code').textContent);
 $('code-copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('code').textContent);$('copy-note').textContent='Copied.';}
  catch{$('copy-note').textContent='Select and copy the code below or download the script.';}
 };
}
if($('discover')){
 GKMethods.attach(document);
 let version=0;
 function invalidate(){
  version++;$('search').disabled=false;$('save-search').hidden=true;
  $('steps').replaceChildren();$('related').replaceChildren();$('results').replaceChildren();
  $('results-note').textContent='';$('method-note').textContent='Search to refresh the suggested approach.';
 }
 $('discover').oninput=invalidate;
 $('discover').onsubmit=async e=>{
  e.preventDefault();invalidate();
  const topic=$('topic').value.trim(),ticket=version;
  if(!topic){$('results-note').textContent='Enter a research topic.';return;}
  const primary=$('primary-method').value.trim(),secondary=$('secondary-method').value.trim();
  const additional=$('extra-methods').value.trim();
  const methods=GKMethods.design({question:topic,focus:primary||secondary||additional?topic:'literature',primary,secondary,additional,area:'Study area',period:'Study period',deliverable:'Report'});
  const query=$('use-methods').checked?[topic,...methods.methods].join(' '):topic;
  $('method-note').textContent=methods.methods.join(' + ')||'Broad evidence review';
  $('steps').replaceChildren(...methods.steps.concat(methods.checks).map(x=>element('li',x)));
  const datasets=S.datasets.filter(d=>d[3].split(' ').some(tag=>methods.tags.includes(tag)));
  for(const [label,title,url] of datasets){
   const row=element('div','');row.append(element('strong',label),link(title+' ↗',url));$('related').append(row);
  }
  if(!datasets.length)$('related').append(...methods.sources.map(text=>element('p',text)),link('Browse the Data Hub','imagery.html'));
  $('results-note').textContent='Searching Crossref…';$('search').disabled=true;
  const records=[];
  try{
   const url=new URL('https://api.crossref.org/works');url.searchParams.set('query.bibliographic',query);url.searchParams.set('rows','12');
   const r=await fetch(url,{signal:AbortSignal.timeout(15000),credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error();
   const items=(await r.json()).message.items;
   if(ticket!==version)return;
   for(const item of items){
    let doi;try{doi=GKResearch.normalizeDoi(item.DOI);}catch{continue;}
    if(!item.title?.[0]||records.some(x=>x.doi===doi))continue;
    const year=item.published?.['date-parts']?.[0]?.[0]||'Undated';
    const title=item.title[0],url='https://doi.org/'+doi;
    records.push({title,year,doi,url});
    const li=element('li','');li.append(link(title+' ('+year+')',url));$('results').append(li);
   }
   $('results-note').textContent=records.length+' publication records. Check the original articles before citing them.';
  }catch{if(ticket===version)$('results-note').textContent='Crossref unavailable. You can still download the method and data suggestions.';}
  finally{
   if(ticket===version){
    $('search').disabled=false;$('save-search').hidden=false;
    $('save-search').onclick=()=>save('research-discovery.json',JSON.stringify({topic,query,records,approaches:methods.methods,methods:methods.steps,checks:methods.checks,sources:methods.sources,datasets},null,2));
   }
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
   reset();$('observations').value='';
   $('unit').textContent=S.units[$('indicator').value];showData($('related'),$('indicator').value);
 };
 $('indicator').onchange=switchKind;switchKind();
 $('observations').oninput=reset;
 $('indicators').onsubmit=e=>{e.preventDefault();render();};
 document.addEventListener('aoi-reset',()=>{reset();$('observations').value='';});
}
})();
