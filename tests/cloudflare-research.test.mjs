import test from 'node:test';
import assert from 'node:assert/strict';
import api,{DailyQuota} from '../worker/index.mjs';
import exporter from '../research/study-export.js';
import study from '../research/study.js';
const origin='https://pilot.example';
function setup(){
 let state,calls=0;
 const quota=new DailyQuota({blockConcurrencyWhile:fn=>fn(),storage:{get:async()=>state,put:async(_,value)=>{state=value;}}});
 const env={ENABLE_PAPER_WRITER:'true',QUOTA:{getByName:()=>({fetch:(u,i)=>quota.fetch(new Request(u,i))})},AI:{run:async(model,opts)=>{
   assert.equal(model,'@cf/openai/gpt-oss-120b');
   assert.equal(opts.max_tokens,3200);
   calls++;
   return {response:'An example result [R1].'};
 }}};
 const send=(ip='192.0.2.1',from=origin,body={section:'full',topic:'Flood',objective:'Review',evidence:'Ref | Observational data'})=>api.fetch(new Request(origin+'/api/research/draft',{method:'POST',headers:{Origin:from,'CF-Connecting-IP':ip,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
 return {send,env,calls:()=>calls};
}
test('bad origins, absent bindings and invalid research never invoke a model',async()=>{
 const {send,env,calls}=setup();
 assert.equal((await send(undefined,'https://other.example')).status,403);
 assert.equal((await send(undefined,origin,{})).status,400);
 delete env.QUOTA;
 assert.equal((await send()).status,503);
 assert.equal(calls(),0);
});
test('quota blocks the third attempt on one IP and eleventh overall',async()=>{
 const {send,calls}=setup();
 assert.equal((await (await send()).json()).draft,'An example result [R1].');
 assert.equal((await send()).status,200);
 assert.equal((await send()).status,429);
 for(let n=2;n<=9;n++)assert.equal((await send('192.0.2.'+n)).status,200);
 assert.equal((await send('192.0.2.10')).status,429);
 assert.equal(calls(),10);
});
test('evidence-only package has no paper when generation fails',async()=>{
 const run=await study.collect('Nigeria flooding',async()=>{throw Error()});
 const data=Buffer.from(exporter.pack({...run,mode:'Evidence only'},'',study));
 assert.ok(data.includes('sources.csv')&&data.includes('downloads.csv'));
 assert.ok(!data.includes('paper.docx')&&!data.includes('paper.md'));
});

test('paused writer redirects to discovery and cannot consume hosted quota by default',async()=>{
 const {env,calls,send}=setup();
 delete env.ENABLE_PAPER_WRITER;
 const redirect=await api.fetch(new Request(origin+'/research/paper.html'),env);
 assert.equal(redirect.headers.get('Location'),origin+'/research/discovery.html');
 assert.equal((await send()).status,503);
 assert.equal(calls(),0);
});

test('retired approach bookmarks redirect to project delivery',async()=>{
 for(const path of ['approach','approach/','approach.html']){
  const response=await api.fetch(new Request(origin+'/research/'+path),{});
  assert.equal(response.status,301);
  assert.equal(response.headers.get('location'),origin+'/research/capabilities.html#project-delivery');
 }
});
