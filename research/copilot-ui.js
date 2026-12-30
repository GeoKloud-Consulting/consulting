(function(){
'use strict';
const C=GKCopilot,$=id=>document.getElementById(id);
const key='gk-copilot-v1';
const fields={focus:'focus',question:'question',area:'area',period:'period',deliverable:'deliverable',bbox:'extent',metric:'metric',notes:'notes'};
function read(){
 return Object.fromEntries(Object.entries(fields).map(([name,id])=>[name,$(id).value.trim()]));
}
function fill(input){
 for(const [name,id] of Object.entries(fields))$(id).value=input[name]||'';
 $('results').hidden=true;
}
function message(text){
 $('message').textContent=text;
 if(text)$('message').focus();
}
function list(id,lines){
 $(id).replaceChildren(...lines.map(line=>{
  const li=document.createElement('li');
  if(typeof line==='string')li.textContent=line;
  else{
   const a=document.createElement('a');
   a.textContent=line.title;a.href=line.url;a.target='_blank';a.rel='noopener noreferrer';
   li.append(a,' · '+line.years+' · '+line.use);
  }
  return li;
 }));
}
function render(project){
 const {brief,plan,warning,metric}=project;
 $('overview').textContent=plan.summary;
 list('flow',brief.flow);
 list('steps',plan.steps);
 list('checks',plan.checks);
 list('data',brief.data.length?brief.data:plan.sources);
 $('guidance').textContent=[...plan.notes,warning||'Suggested script workflow · '+metric,'Verify source coverage and methods before analysis.'].join(' ');
 $('results').hidden=false;
}
function download(project){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([C.report(project)],{type:'text/plain;charset=utf-8'}));
 a.download='GeoKloud-research-plan.txt';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function run(command){
 try{
  const input=read();
  if(command&&C.commands[command][0]&&!input.question&&!input.area&&!input.period&&!input.focus){
   location.assign('/research/'+ C.commands[command][0]+'/'+(command==='review-map'?'#quality':''));
   return;
  }
  if(!$('details').reportValidity())return;
  const project=C.build(input);
  render(project);
  let stored=true;
  try{sessionStorage.setItem(key,JSON.stringify(input));}catch{stored=false;}
  if(command==='export-project')return download(project);
  if(!command){
   if(!stored)return message('Tab storage is unavailable. Download the plan to keep it.');
   message('');$('results').focus();return;
  }
  if(!stored)throw Error('Enable tab storage to share study details with another tool.');
  const record=C.handoff(project,command);
  const id='gk-brief-'+crypto.randomUUID();
  sessionStorage.setItem(id,JSON.stringify(record));
  location.assign('/research/'+ record.tool+'/#'+id);
 }catch(e){message(e.message);}
}
for(const [id,d] of Object.entries(GKWorkflows.catalogue)){
 if(id!=='CUSTOM')$('metric').add(new Option(id+' · '+d.name,id));
}
for(const [command,[,label]] of Object.entries(C.commands)){
 const button=document.createElement('button'),name=document.createElement('strong');
 button.type='button';name.textContent='/'+command;
 button.append(name,label);button.onclick=()=>run(command);
 $('commands').append(button);
}
$('ask').onsubmit=event=>{
 event.preventDefault();
 try{
  const {input,command}=C.parse($('prompt').value);
  if(input)fill(input);
  if(!input&&!command)return message('Enter a research question.');
  $('prompt').value='';
  run(command);
 }catch(e){message(e.message);}
};
for(const button of document.querySelectorAll('[data-example]')){
 button.onclick=()=>{$('prompt').value=button.dataset.example;$('ask').requestSubmit();};
}
$('details').onsubmit=event=>{event.preventDefault();run();};
$('details').oninput=()=>{$('results').hidden=true;message('');};
$('download').onclick=()=>run('export-project');
$('clear').onclick=()=>{
 $('details').reset();$('ask').reset();$('results').hidden=true;
 for(const id of ['overview','flow','data','steps','checks','guidance'])$(id).replaceChildren();
 try{sessionStorage.removeItem(key);}catch{return message('Could not clear browser storage. Close this tab to clear the study.');}
 message('Study cleared.');
};
try{
 const saved=JSON.parse(sessionStorage.getItem(key));
 if(saved){fill(saved);render(C.build(saved));}
}catch{message('Could not restore the study. Enter a question to start again.');}
})();
