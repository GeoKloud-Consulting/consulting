'use strict';
const feed=''; // Optional published, sanitised Apps Script /exec URL.
const $=id=>document.getElementById(id),{category,key,filter,el,date}=GKCommunity;
const today=()=>new Date(Date.now()+3600000).toISOString().slice(0,10);
const fmt=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const storage='gkc-opportunities-v1';
let saved=new Set(),data,page=0;
try{saved=new Set(JSON.parse(localStorage.getItem(storage)||'[]'));}catch{}
function card(item){
 const article=el('article',''),left=el('div',''),right=el('div','');
 left.append(el('small',item.category),el('h3',item.title),el('p',[item.organisation,item.location,item.country].filter(Boolean).join(' · ')));
 const details=el('details',''),apply=el('a','View listing ↗');
 apply.href=item.url;apply.target='_blank';apply.rel='noopener noreferrer';apply.className='primary';
 details.append(el('summary','Details & application'),el('p',item.description||'See the official listing for full requirements.'),apply);
 if(date(item.checked))details.append(el('p','Tracker link check · '+fmt(item.checked)));
 left.append(details);
 const button=el('button',''),id=key(item);
 function state(){button.textContent=saved.has(id)?'Saved ✓':'Save';button.setAttribute('aria-pressed',String(saved.has(id)));button.setAttribute('aria-label',button.textContent+' '+item.title);}
 state();button.onclick=()=>{
   if(saved.has(id))saved.delete(id);else saved.add(id);
   try{localStorage.setItem(storage,JSON.stringify([...saved]));}catch{$('fresh').textContent='Saved for this visit only. Browser storage unavailable.';}
   state();if($('saved').checked)render();
 };
 right.append(el('div',item.deadline?'Due '+fmt(item.deadline):item.rolling?'Rolling deadline':'Check deadline'),button);
 article.append(left,right);return article;
}
function render(){
 if(!data)return;
 const fields={};for(const k of ['query','category','window','sort'])fields[k]=$(k).value;
 for(const k of ['saved','remote'])fields[k]=$(k).checked;
 const results=filter(data.items,fields,today(),saved),pages=Math.ceil(results.length/10);
 page=Math.max(0,Math.min(page,pages-1));
 $('count').textContent=results.length+' '+(results.length===1?'opportunity':'opportunities');
 $('list').replaceChildren(...results.slice(page*10,page*10+10).map(card));
 if(!results.length)$('list').append(el('p',fields.saved?'No saved listings match these filters.':'No matches. Try a broader search or clear filters.'));
 $('pagination').hidden=pages<2;$('prev').disabled=!page;$('next').disabled=page+1>=pages;
 $('page').textContent='Page '+(page+1)+' of '+pages;
}
for(const k of ['query','category','window','sort','saved','remote'])$(k).oninput=()=>{page=0;render();};
$('clear').onclick=()=>{for(const k of ['query','category','window'])$(k).value='';$('sort').value='latest';$('saved').checked=$('remote').checked=false;page=0;render();};
for(const k of ['prev','next'])$(k).onclick=()=>{page+=k==='next'?1:-1;render();$('count').scrollIntoView({block:'start'});};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
async function read(url){
 const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error();
 const payload=await r.json();
 if(!date(payload.day)||!Array.isArray(payload.items))throw Error();
 return payload;
}
(async()=>{
 try{
  let label='Snapshot';
  if(feed)try{data=await read(feed);label='Tracker refreshed';}catch{label='Live feed unavailable · snapshot';}
  if(!data)data=await read('listings.json');
  $('fresh').textContent=label+' · '+fmt(data.day);
  for(const c of [...new Set(data.items.map(x=>category(x.category)))].sort())$('category').add(new Option(c,c));
  render();
 }catch{$('count').textContent='Listings unavailable. Please retry later.';}
})();
$('campaign').oninput=()=>{$('send').hidden=true;$('send').removeAttribute('href');$('notice').textContent='';};
$('campaign').onsubmit=e=>{
 e.preventDefault();
 const url=new URL($('url').value);
 if(url.protocol!=='https:'||url.username||url.password||!$('company').value.trim()){$('notice').textContent='Enter the organisation and a public HTTPS address.';return;}
 const body=['Please send a quote for a '+$('placement').value.toLowerCase()+'.','Organisation: '+$('company').value.trim(),'Official link: '+url.href,$('brief').value.trim()].join('\n');
 $('send').href='mailto:geokloudconsulting@gmail.com?subject='+encodeURIComponent('Opportunities Hub · '+$('placement').value)+'&body='+encodeURIComponent(body);
 $('send').hidden=false;$('notice').textContent='Review and send from your email app. Nothing has been submitted or charged.';
};
