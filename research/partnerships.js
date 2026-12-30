(function(){
'use strict';
const $=id=>document.getElementById(id),form=$('partner-form');
const offers=[...form.querySelectorAll('[name=service]')];
const examples={
 university:['portal','workshop'],
 ngo:['field','baseline','evaluation'],
 government:['dashboard','portal'],
 development:['cohort','evaluation']
};
const chosen=()=>offers.filter(item=>item.checked);
const title=item=>item.closest('label').querySelector('strong').textContent;
const val=id=>$(id).value.trim();
function refresh(){
 $('draft').hidden=true;
 $('letter').textContent=$('error').textContent=$('feedback').textContent='';
 $('send').removeAttribute('href');
 const items=chosen();
 $('selected').textContent=items.length?items.length+' selected · '+items.map(title).join(' · '):'Choose at least one service.';
 const hints=$('guidance');hints.replaceChildren();
 if(items.length){
  const list=document.createElement('ul');
  for(const item of items){
   const li=document.createElement('li');li.textContent=item.dataset.prompt;list.append(li);
  }
  hints.append('Useful details to include',list);
 }
}
let exampleText='';
for(const button of document.querySelectorAll('[data-sector]')){
 button.hidden=false;
 button.addEventListener('click',()=>{
  const sector=button.dataset.sector;
  $('sector').value=sector;
  const old=val('objective');
  if(!old||old===exampleText){
   exampleText=button.closest('article').querySelector('p').textContent;
   $('objective').value=exampleText;
  }
  for(const item of offers)item.checked=examples[sector].includes(item.value);
  refresh();
  $('scope-heading').tabIndex=-1;$('scope-heading').focus();
 });
}
form.addEventListener('input',refresh);
form.addEventListener('reset',()=>{exampleText='';setTimeout(refresh,0);});
form.addEventListener('submit',event=>{
 event.preventDefault();
 refresh();
 const items=chosen();
 if(!items.length){$('error').textContent='Choose at least one service.';offers[0].focus();return;}
 for(const el of form.querySelectorAll('[required]')){
  if(!el.value.trim()){$('error').textContent='Complete the highlighted field.';el.focus();return;}
 }
 const body=['Dear GeoKloud Consulting,','','Please prepare a proposal for the following institutional project.','',
  'Organisation: '+val('institution')+' ('+$('sector').selectedOptions[0].textContent+')',
  'Contact: '+val('contact-name')+' <'+val('contact-email')+'>','',
  'Requested services',...items.map(item=>'• '+title(item)),'',
  'Objective and expected outputs',val('objective'),'',
  'Coverage: '+val('region'),'Timeline: '+val('schedule'),
  'Budget: '+(val('budget')||'To be discussed'),'Procurement: '+(val('route')||'To be discussed'),'',
  'Please outline deliverables, milestones, fees, handover arrangements and any separate costs for hosting or support.'].join('\n');
 $('letter').textContent=body;
 const mail='mailto:geokloudconsulting@gmail.com?subject=Institutional%20project%20proposal%20request&body='+encodeURIComponent(body);
 $('send').hidden=mail.length>1900;
 if(!$('send').hidden)$('send').href=mail;
 $('draft').hidden=false;$('draft-title').focus();
});
$('copy').addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText($('letter').textContent);$('feedback').textContent='Request copied.';}
 catch{$('feedback').textContent='Select the draft above and copy it manually.';}
});
$('save').addEventListener('click',()=>{
 const url=URL.createObjectURL(new Blob([$('letter').textContent],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='GeoKloud-Partnership-Brief.txt';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
});
form.querySelector('.request').hidden=false;
refresh();
})();
