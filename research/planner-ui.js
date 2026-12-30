(function(root){
'use strict';
const $=id=>document.getElementById(id),B=root.GKBrief,E=root.GKBriefExport;
let active,search;
function node(name,text){
 const el=document.createElement(name);
 el.textContent=text;
 return el;
}
function external(label,url){
 const a=node('a',label);
 a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 return a;
}
function reset(){
 search?.abort();search=null;active=null;
 $('plan-layout').classList.remove('ready');
 $('brief-status').textContent='';
 $('brief-search-status').textContent='';
 $('brief-refs').replaceChildren();
 $('brief-search').disabled=false;
}
function render(input,plan){
 reset();
 if(input.bbox?.trim())root.GKResearch.buildImageryQuery({bbox:input.bbox,collection:'landsat-c2-l2',cloud:100,start:'2020-01-01',end:'2020-01-01'});
 const b=B.build(input,plan);
 active={input,plan,b};
 for(const key of ['objectives','procedures','software','formulas','stats','limitations']){
  $('plan-'+key).replaceChildren(...b[key].map(t=>node('li',t)));
 }
 $('plan-access').hidden=!b.data.length;
 $('plan-datasets').replaceChildren(...b.data.map(d=>{
  const tr=document.createElement('tr'),td=document.createElement('td');
  const link=external('Get data ↗',d.url);link.setAttribute('aria-label','Get data · '+d.title);
  td.append(link);
  tr.append(...[d.title,d.years,d.scale,d.use].map(t=>node('td',t)),td);
  return tr;
 }));
 $('brief-query').value=b.query;
 $('plan-flow').setAttribute('aria-label',b.flow.join(' → '));
 E.chart($('plan-flow'),b.flow,b.diagram);
 const names={'land-cover':'Dominant land cover · Dynamic World',flood:'Candidate surface water · optical imagery',rainfall:'Rainfall · CHIRPS',NDVI:'NDVI · Sentinel-2',NDBI:'NDBI · Sentinel-2'};
 $('brief-metric').replaceChildren(...b.available.map(id=>new Option(names[id],id)));
 $('brief-metric').disabled=$('plan-script').disabled=!b.available.length;
 $('brief-support').textContent=b.available.length?'Generate one supported workflow at a time. The generator opens with the latest study year where possible. Select a short event window for flooding.':'No compatible geospatial script was identified for this topic and period.';
 if(!b.available.length)$('brief-metric').append(new Option('No matching workflow',''));
 if(b.diagram){
  $('brief-support').textContent+=' The available scripts cover individual inputs only. Neither optical water detection nor daily rainfall calculates urban flood risk.';
 }
 $('plan-layout').classList.add('ready');
 toggleAll(false);
 $('plan-result').querySelector('details').open=true;
 $('plan-title').focus({preventScroll:true});
 $('plan-output').scrollIntoView({block:'start'});
}
function toggleAll(open){
 $('plan-result').querySelectorAll('details').forEach(el=>{el.open=open;});
 $('plan-expand').textContent=open?'Collapse all':'Expand all';
}
$('plan-expand').onclick=()=>toggleAll($('plan-expand').textContent==='Expand all');
$('plan-edit').onclick=()=>{
 reset();$('plan-result').hidden=true;$('plan-empty').hidden=false;
 $('plan-status').textContent='';$('research-focus').focus();
};
function clearSearch(){
 search?.abort();search=null;
 $('brief-search').disabled=false;$('brief-refs').replaceChildren();$('brief-search-status').textContent='';
 if(active){active.b.refs=[];active.b.query=$('brief-query').value.trim();}
}
$('brief-query').oninput=clearSearch;
$('brief-search').onclick=async()=>{
 if(!active)return;
 clearSearch();
 const out=$('brief-search-status'),b=active.b;
 if(!b.query){out.textContent='Enter a topic to search.';return;}
 const ticket=search=new AbortController(),timer=setTimeout(()=>ticket.abort(),15000);
 $('brief-search').disabled=true;out.textContent='Searching Crossref…';
 try{
  const refs=await B.search(b.query,ticket.signal);
  if(ticket!==search)return;
  b.refs=refs;b.searched=b.query;
  for(const r of refs){
   const li=node('li',r.citation+' ');
   li.append(external(r.doi,r.url));$('brief-refs').append(li);
  }
  out.textContent=refs.length?'Candidate publications included in your downloads. Verify their relevance and publication status.':'No usable DOI records found. Try fewer keywords.';
 }catch{
  if(ticket===search)out.textContent='Crossref could not be reached. Retry or use Research Discovery below. Your brief is still available.';
 }finally{
  clearTimeout(timer);
  if(ticket===search){search=null;$('brief-search').disabled=false;}
 }
};
function text(){
 const {plan,b}=active;
 return [plan.title,'GeoKloud Consulting · Draft for review',...B.sections(plan,b).flatMap(([title,rows])=>['',title,...rows])].join('\n');
}
function download(type){
 if(!active)return;
 const {plan,b}=active,diagram=$('plan-flow'),sections=B.sections(plan,b);
 try{
  let file;
  if(type==='docx')file=new Blob([E.word(plan.title,sections,diagram)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  if(type==='png')file=new Blob([E.bytes(diagram,'png')],{type:'image/png'});
  if(type==='pdf')file=E.pdf(plan.title,sections,diagram,document.createElement('canvas'));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);a.download='GeoKloud-'+(type==='png'?'workflow':'research-brief')+'.'+type;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  $('brief-status').textContent=type.toUpperCase()+' download prepared.';
 }catch{$('brief-status').textContent='Export failed. Try the text download or a shorter brief.';}
}
$('brief-print').onclick=()=>{
 const folded=Array.from($('plan-result').querySelectorAll('details')).filter(d=>!d.open);
 folded.forEach(d=>{d.open=true;});
 root.addEventListener('afterprint',()=>folded.forEach(d=>{d.open=false;}),{once:true});
 root.print();
};
$('plan-word').onclick=()=>download('docx');
$('plan-pdf').onclick=()=>download('pdf');
$('plan-chart').onclick=()=>download('png');
function transfer(tool){
 if(!active)return;
 const {input,b}=active;
 try{
  const id='gk-brief-'+crypto.randomUUID();
  const now=Date.now();
  for(const k of Object.keys(sessionStorage)){
   if(k.startsWith('gk-brief-')){
    try{if(JSON.parse(sessionStorage.getItem(k)).expires<now)sessionStorage.removeItem(k);}catch{}
   }
  }
  sessionStorage.setItem(id,JSON.stringify({input,tool,query:b.query,refs:b.refs,metric:$('brief-metric').value,year:b.last,expires:now+1800000}));
  location.assign('/research/'+ tool+'/#'+id);
 }catch{$('brief-status').textContent='Private transfer unavailable. Download the brief and open the tool from Research tools.';}
}
$('plan-script').onclick=()=>transfer('scripts');
for(const btn of document.querySelectorAll('[data-tool]'))btn.onclick=()=>transfer(btn.dataset.tool);
root.GKPlanner={reset,render,text};
})(globalThis);
