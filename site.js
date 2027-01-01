(function(){
 const byId=id=>document.getElementById(id);
 const menu=byId('nav'),toggle=byId('toggle');
 function setMenu(open){
  menu.classList.toggle('open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'Close':'Menu';
 }
 toggle.onclick=()=>setMenu(!menu.classList.contains('open'));
 document.addEventListener('click',event=>{if(event.target!==toggle&&!event.target.closest("summary"))setMenu(false);});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.classList.contains('open')){setMenu(false);toggle.focus();}
 });
 const form=byId('enquiry');
 if(!form)return;
 const service=byId('service'),selected=new URLSearchParams(location.search).get('service');
 if([...service.options].some(o=>o.value===selected))service.value=selected;
 form.oninput=()=>{byId('draft').hidden=true;byId('status').textContent='';};
 form.onsubmit=event=>{
  event.preventDefault();
  const area=service.selectedOptions[0].textContent;
  const body=['Hello GeoKloud Consulting,','','Service requested: '+area,
   'Study area or organisation: '+byId('scope').value.trim(),
   'Preferred deadline: '+(byId('due').value||'Flexible'),'',byId('brief').value.trim()].join('\n');
  byId('message').textContent=body;
  byId('compose').href='mailto:geokloudconsulting@gmail.com?subject='+encodeURIComponent('Project enquiry · '+area)+'&body='+encodeURIComponent(body);
  byId('draft').hidden=false;byId('compose').focus();
 };
 byId('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(byId('message').textContent);byId('status').textContent='Copied to clipboard.';}
  catch{byId('status').textContent='Select the draft above to copy it manually.';}
 };
})();
const groups=document.querySelectorAll('#nav details');
document.addEventListener('click',e=>groups.forEach(g=>{if(!g.contains(e.target))g.open=false}));
document.addEventListener('keydown',e=>{if(e.key==='Escape')groups.forEach(g=>g.open=false)});
