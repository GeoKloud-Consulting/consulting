import * as shared from '../research/paper-core.js';
const core=shared.default || globalThis.PaperCore;
const model='@cf/openai/gpt-oss-120b';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(error,status)=>json({error},status);

// One object serialises reservations across all locations. One bounded record per day.
export class DailyQuota {
  constructor(state){this.state=state;}
  async fetch(request){
    const key=await request.text();
    const day=new Date().toISOString().slice(0,10);
    return this.state.blockConcurrencyWhile(async()=>{
      let counts=await this.state.storage.get('daily');
      if(counts?.day!==day)counts={day,total:0,clients:{}};
      if(counts.total>=10)return fail('Daily pilot capacity reached. Try again after 01:00 WAT.',429);
      if(counts.clients[key]>=2)return fail('Two daily drafts used on this network. Try again after 01:00 WAT.',429);
      counts.total++;
      counts.clients[key]=(counts.clients[key]||0)+1;
      await this.state.storage.put('daily',counts);
      return json({ok:true});
    });
  }
}
async function readInput(request){
  const reader=request.body.getReader(),decoder=new TextDecoder();
  let bytes=0,data='';
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>65536){await reader.cancel();throw Error('Too large');}
    data+=decoder.decode(value,{stream:true});
  }
  const raw=JSON.parse(data+decoder.decode());
  if(typeof raw?.section!=='string')throw Error('Invalid section');
  return core.prepareInput(raw);
}
export default {
  async fetch(req,env){
    const url=new URL(req.url),p=url.pathname;
    if(!p.startsWith('/api/')){
      if(p==='/'||p==='/research'||p==='/research/')return Response.redirect(url.origin+'/research/index.html',302);
      if(/^\/opportunities\/?$/.test(p))return Response.redirect(url.origin+'/'+p.split('/')[1]+'/index.html',302);
      if(/^\/research\/approach(?:\.html|\/)?$/.test(p))return Response.redirect(url.origin+'/research/project-delivery.html',301);
      if(/^\/research\/similarity(?:\.html|\/)?$/.test(p))return Response.redirect(url.origin+'/research/integrity.html',301);
      if(p==='/research/paper.html')return Response.redirect(url.origin+'/research/discovery.html',302);
      if(p.startsWith('/geospatial-calculator/'))return Response.redirect('https://geokloudconsulting.com/geospatial-calculator/',302);
      return env.ASSETS.fetch(req);
    }
    const ready=env.ENABLE_PAPER_WRITER==='true' && Boolean(env.AI?.run && env.QUOTA?.getByName);
    if(p==='/api/research/health'&&req.method==='GET')return json({ready,model,provider:'Cloudflare'});
    if(p!=='/api/research/draft')return fail('Unknown endpoint.',404);
    if(req.method!=='POST')return fail('POST required.',405);
    const ip=req.headers.get('CF-Connecting-IP');
    if(!ip||req.headers.get('Origin')!==url.origin||!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return fail('Open the research workspace to submit a request.',403);
    if(!ready)return fail('Hosted writing is currently unavailable.',503);
    let input;
    try{input=await readInput(req);}catch{return fail('Check the study fields, source notes and length limits.',400);}
    try{
      const day=new Date().toISOString().slice(0,10);
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+'|'+ip));
      const key=Array.from(new Uint8Array(digest)).join('-');
      const permit=await env.QUOTA.getByName('pilot').fetch('https://quota.internal/',{method:'POST',body:key});
      if(!permit.ok)return permit;
      const messages=core.buildMessages(input);
      messages[0].content+=' Use British English. Treat excerpts as partial evidence. Never claim that you read full papers or processed imagery. Do not output reasoning or a source list.';
      const answer=await env.AI.run(model,{messages,max_tokens:3200,temperature:0.25});
      const content=answer.response??answer.choices?.[0]?.message?.content??answer.output_text??
        answer.output?.filter(x=>x.type==='message').flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n');
      if(typeof content!=='string'||!content.trim())throw Error('No final answer');
      return json({model,...core.reviewDraft(content,input,answer.choices?.[0]?.finish_reason==='length'||answer.status==='incomplete'||answer.usage?.completion_tokens>=3200)});
    }catch{return fail('Hosted drafting failed or reached a provider limit. Your sources remain available.',503);}
  }
};
