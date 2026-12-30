// One-use handoff. No study text in URLs and no automatic requests to data providers.
(function(){
'use strict';
const id=location.hash.slice(1);
if(!/^gk-brief-[a-f0-9-]{36}$/.test(id))return;
let record;
try{
 record=JSON.parse(sessionStorage.getItem(id));
 sessionStorage.removeItem(id);
}catch{return;}
if(!record||!record.input||!(record.expires>Date.now())||!location.pathname.endsWith('/'+record.tool+'.html'))return;
const {input,query,tool,metric,refs,year}=record;
const $=id=>document.getElementById(id);
function fill(id,value){
 const field=$(id);
 if(!field)return;
 field.value=String(value||'').slice(0,field.maxLength>0?field.maxLength:300000);
 field.dispatchEvent(new Event('input',{bubbles:true}));
}
const panel=document.createElement('aside');
panel.className='wrap brief-context';
const head=document.createElement('strong'),note=document.createElement('p');
head.textContent=input.focus+' · '+input.area+' · '+input.period;
note.textContent=input.question;
panel.append(head,note);
document.querySelector('main .page-intro')?.after(panel);
if(tool==='discovery'){
 fill('topic',query||input.focus);
 fill('primary-method',input.primary);fill('secondary-method',input.secondary);fill('extra-methods',input.additional);
}
if(tool==='map')fill('map-title',input.focus+' · '+input.area+' · '+input.period);
if(tool==='integrity'){
 if(refs.length&&!$('refs').value)fill('refs',refs.map((r,i)=>'['+(i+1)+'] '+r.citation+' '+r.url).join('\n'));
 note.textContent+=refs.length?' Review the candidate references and add your manuscript.':' Add your manuscript and references to begin.';
}
if(tool==='imagery'||tool==='scripts'){
 const script=tool==='scripts',box=script?'box':'bbox';
 if(script)fill('metric',metric);
 else if(year>=1982)fill('collection','landsat-c2-l2');
 const option=Array.from($('whole-year').options).find(o=>o.value===String(year));
 if(option){
  $('whole-year').value=option.value;
  $('whole-year').dispatchEvent(new Event('change',{bubbles:true}));
 }else{
  fill(script?'start':'start-date','');fill(script?'end':'end-date','');
 }
 fill(box,input.bbox);
 $(box).dispatchEvent(new Event('change',{bubbles:true}));
 note.textContent+=(option?' Showing '+year+' only.':' Choose dates within the study period.')+
  (input.bbox?' Confirm the study bounds.':' Draw your study area on the map.')+
  (script&&metric==='flood'?' Select a short event window before using the script.':'');
}
})();
