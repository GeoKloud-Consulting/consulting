(function(){
'use strict';
const $=id=>document.getElementById(id);
const items=[...document.querySelectorAll('[data-product]')];
const selected=new Set(),key='geokloud.store.selection.v1';
const name=item=>item.querySelector('h3').textContent;
try{
 const saved=JSON.parse(localStorage.getItem(key));
 if(Array.isArray(saved))for(const item of items)if(saved.includes(item.dataset.product))selected.add(item);
}catch{/* Selection still works without storage. */}
function update(){
 const count=selected.size;
 $('basket').textContent='Selection ('+count+')';
 $('empty').hidden=count>0;$('contact-options').hidden=count===0;
 $('selection').replaceChildren();
 for(const item of items){
  const button=item.querySelector('.pick'),added=selected.has(item);
  button.setAttribute('aria-pressed',String(added));
  button.textContent=added?'✓ Selected · Remove':'Add to quote';
  button.setAttribute('aria-label',button.textContent+' · '+name(item));
 }
 for(const item of selected){
  const row=document.createElement('li'),remove=document.createElement('button');
  row.textContent=name(item);remove.type='button';remove.textContent='Remove';
  remove.setAttribute('aria-label','Remove '+name(item));
  remove.onclick=()=>{toggle(item);($('selection').querySelector('button')||$('basket')).focus();};
  row.append(remove);$('selection').append(row);
 }
 const draft=['Hello GeoKloud Consulting,','Please quote for a one-time purchase of the following digital packs.',...[...selected].map(item=>'• '+name(item)),'Intended use — '+$('usage').value,'Please confirm the price, licence and delivery arrangements.'].join('\n');
 $('message').textContent=count?draft:'';
 $('email').href='mailto:geokloudconsulting@gmail.com?subject=Digital%20Store%20quote&body='+encodeURIComponent(draft);
 $('whatsapp').href='https://wa.me/2347070843632?text='+encodeURIComponent(draft);
 $('notice').textContent='';
}
function toggle(item){
 if(selected.has(item))selected.delete(item);else selected.add(item);
 try{localStorage.setItem(key,JSON.stringify([...selected].map(i=>i.dataset.product)));}catch{}
 update();
 $('notice').textContent=selected.size+' pack(s) selected.';
}
for(const item of items){
 const button=item.querySelector('.pick');button.hidden=false;button.onclick=()=>toggle(item);
}
const filters=document.querySelectorAll('[data-filter]');
for(const f of filters)f.onclick=()=>{
 for(const button of filters)button.setAttribute('aria-pressed',String(button===f));
 for(const item of items)item.hidden=f.dataset.filter!=='all'&&item.dataset.product!==f.dataset.filter;
};
$('usage').onchange=update;
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('message').textContent);$('notice').textContent='Request copied.';}
 catch{$('notice').textContent='Select and copy the request above.';}
};
document.querySelector('.filters').hidden=document.querySelector('.order-panel').hidden=$('basket').hidden=false;
update();
})();
