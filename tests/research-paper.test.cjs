const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {once}=require('node:events');
const {prepareInput,buildMessages,reviewDraft,exportDraft}=require('../research/paper-core.js');
const {createServer}=require('../scripts/research-local-server.cjs');
const payload={topic:'Flood exposure in Abuja',objective:'Assess exposure',methods:'Proposed satellite analysis',findings:'',evidence:'DOI 10.1234/example | A source describes flood exposure.',section:'full'};
test('draft context is evidence-led and explicitly refuses fabricated results or references',()=>{
  const input=prepareInput(payload);
  assert.equal(input.sources[0].id,'R1');
  assert.match(buildMessages(input)[0].content,/Never invent data/);
  assert.match(buildMessages(input)[1].content,/Proposed satellite analysis/);
  assert.throws(()=>prepareInput({...payload,section:'unsupported'}));
  assert.throws(()=>prepareInput({...payload,methods:'',evidence:''}));
  assert.throws(()=>prepareInput({...payload,evidence:'bad line'}));
  assert.throws(()=>prepareInput({...payload,evidence:' | evidence'}));
  assert.throws(()=>prepareInput({...payload,methods:'x'.repeat(4000),evidence:'Ref | '+'x'.repeat(11000)}));
  const result=reviewDraft('Flood exposure [R1]. Missing [R9]. [EVIDENCE NEEDED]',input,true);
  assert.match(result.warnings.join(' '),/R9/);
  assert.match(result.warnings.join(' '),/output limit/);
  assert.match(exportDraft(result.draft,result.sourceRegister),/Supplied source register/);
});
test('local bridge invokes only installed allowlisted local model, validates origin and exposes no repo secrets',async()=>{
  const calls=[];
  const fetchImpl=async(url,options={})=>{
    calls.push({url,options});
    if(url.endsWith('/api/tags'))return Response.json({models:[{name:'qwen2.5:7b'}]});
    if(url.endsWith('/api/chat'))return Response.json({message:{content:'## Introduction\nEvidence of flood exposure [R1].'},done_reason:'stop'});
    throw new Error('Unexpected outbound destination');
  };
  assert.throws(()=>createServer({model:'remote:cloud'}));
  const server=createServer({fetchImpl,model:'qwen2.5:7b'});server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  try{
    let r=await fetch(base+'/api/research/health');assert.equal((await r.json()).ready,true);
    r=await fetch(base+'/api/research/draft',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://untrusted.example'},body:JSON.stringify(payload)});assert.equal(r.status,403);
    r=await fetch(base+'/api/research/draft',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(payload)});assert.equal(r.status,200);
    const result=await r.json();assert.match(result.draft,/Introduction/);assert.equal(result.sourceRegister[0].id,'R1');
    const chat=calls.find(x=>x.url.endsWith('/api/chat'));assert.equal(chat.url,'http://127.0.0.1:11434/api/chat');
    const sent=JSON.parse(chat.options.body);assert.equal(sent.model,'qwen2.5:7b');assert.equal(sent.stream,false);assert.equal(chat.options.redirect,'error');
    r=await fetch(base+'/.git/config');assert.equal(r.status,404);
    r=await fetch(base+'/scripts/research-local-server.cjs');assert.equal(r.status,404);
    r=await fetch(base+'/research/paper.html');assert.equal(r.status,200);assert.match(await r.text(),/Research paper writer/);
  } finally{server.close();await once(server,'close');}
});
test('offline model does not generate simulated output',async()=>{
  const fetchImpl=async(url)=>{assert.match(url,/\/api\/tags$/);return Response.json({models:[]});};
  const server=createServer({fetchImpl,model:'qwen2.5:7b'});server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  try{
    const r=await fetch(base+'/api/research/draft',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(payload)});
    assert.equal(r.status,503);
    assert.equal((await r.json()).draft,undefined);
  }finally{server.close();await once(server,'close');}
});
test('paper is linked in the directories, public generation is gated, bibliography search is separate and output is editable',()=>{
  for(const file of ['index','tools','planner','doi','imagery','similarity','map'])assert.match(fs.readFileSync('research/'+file+'.html','utf8'),/href="paper.html"/);
  const html=fs.readFileSync('research/paper.html','utf8'),js=fs.readFileSync('research/paper.js','utf8');
  assert.match(html,/id="paper-generate" disabled/);assert.match(html,/<textarea id="paper-draft"/);
  assert.ok(js.includes('/api/research/health'));assert.ok(!js.includes('location.hostname'));assert.match(js,/https:\/\/api.crossref.org\/works/);assert.match(js,/draft.value=result.draft/);
  assert.doesNotMatch(js,/innerHTML/);
});
