const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../research',name),'utf8');
const C=require('../research/copilot');
const example='Analyse vegetation change in Abuja between 2000 and 2025 using Landsat imagery';
test('Copilot recognises a multi-year question, keeps private notes out of handoffs and flags incompatible scripts',()=>{
 const {input}=C.parse(example);
 assert.equal(input.area,'Abuja');assert.equal(input.period,'2000–2025');
 const p=C.build({...input,notes:'private note'});
 assert.equal(p.metric,'NDVI');
 assert.match(C.report(p),/private note/);
 assert.match(C.report(p),/Landsat 5/);
 const r=C.handoff(p,'find-data');
 assert.equal(r.collection,'landsat-c2-l2');assert.equal(r.year,2025);
 assert.doesNotMatch(JSON.stringify(r),/private note/);
 assert.throws(()=>C.handoff(p,'generate-script'),/Sentinel/);
 assert.throws(()=>C.parse('/constructor'));
 assert.throws(()=>C.build({...input,bbox:'1,2,3,0'}));
 assert.equal(C.parse('/discover').command,'discover');
});
test('Copilot starts offline, builds workflows, routes by opaque ID and clears the saved study',()=>{
 const fields={},storage=new Map(),html=read('copilot.html');
 function el(){return {value:'',add(){},focus(){},append(){},replaceChildren(){},reportValidity(){return true;},reset(){}};}
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))fields[id]=el();
 let destination;
 const context=vm.createContext({URL,Option:function(){},crypto:require('node:crypto').webcrypto,
  document:{getElementById:id=>fields[id],querySelectorAll:()=>[],querySelector:()=>null,createElement:el,addEventListener(){}},
  sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  location:{assign:url=>destination=url}});
 for(const [,src] of html.matchAll(/<script defer src="([^"]+)"/g))vm.runInContext(read(src),context,{filename:src});
 function ask(value){fields.prompt.value=value;fields.ask.onsubmit({preventDefault(){}});}
 ask(example);assert.equal(fields.area.value,'Abuja');assert.equal(fields.results.hidden,false);
 assert.match(fields.overview.textContent,/Abuja/);
 ask('/find-data');assert.match(destination,/^imagery\.html#gk-brief-[0-9a-f-]{36}$/);
 assert.equal(JSON.parse(storage.get(destination.split('#')[1])).input.area,'Abuja');
 fields.clear.onclick();assert.ok(!storage.has('gk-copilot-v1'));
});
test('all connected workspaces accept Copilot records without running a search or submitting forms',()=>{
 const input=C.parse('Assess rainfall in Abuja in 2025').input;
 const project=C.build({...input,bbox:'7,8,8,9'});
 for(const [cmd,[tool]] of Object.entries(C.commands)){
  if(!tool)continue;
  const fields={},html=read(tool+'.html');
  assert.match(html,/brief-context.js/);
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))fields[id]={options:[{value:'2025'}],dispatchEvent:e=>assert.notEqual(e.type,'submit')};
  const record=C.handoff(project,cmd);
  vm.runInNewContext(read('brief-context.js'),{Event,location:{hash:'#gk-brief-'+'a'.repeat(36),pathname:'/research/'+tool+'.html'},
   sessionStorage:{getItem:()=>JSON.stringify(record),removeItem(){}},
   document:{getElementById:id=>fields[id],querySelector:()=>({after(){}}),createElement:()=>({append(){}})}});
  if(tool==='planner')assert.equal(fields.question.value,input.question);
  if(tool==='environment')assert.equal(fields.year.value,'2025');
  if(tool==='scripts')assert.equal(fields.metric.value,'rainfall');
  if(cmd==='review-map')assert.equal(fields.quality.open,true);
 }
});
test('tool dropdown closes on escape and outside interaction',()=>{
 const handlers={};let focused=false;
 const menu={open:true,contains:t=>t===menu,querySelector:()=>({focus(){focused=true;}}),addEventListener(){}};
 vm.runInNewContext(read('navigation.js'),{document:{querySelector:()=>menu,addEventListener:(n,f)=>handlers[n]=f}});
 handlers.click({target:menu});assert.equal(menu.open,true);
 handlers.keydown({key:'Escape'});assert.equal(menu.open,false);assert.ok(focused);
 menu.open=true;handlers.focusin({target:{}});assert.equal(menu.open,false);
 menu.open=true;handlers.click({target:{}});assert.equal(menu.open,false);
});
