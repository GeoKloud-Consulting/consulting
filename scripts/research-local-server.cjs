'use strict';
// A loopback-only bridge to an explicitly installed, local Ollama model.
// It never pulls a model, contacts a hosted model, or exposes the repository root.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {prepareInput,buildMessages,reviewDraft} = require('../research/paper-core.js');
const ROOT=path.resolve(__dirname,'..');
const MODEL_URL='http://127.0.0.1:11434';
const MODELS=new Set(['qwen2.5:3b','qwen2.5:7b']);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
function json(res,status,object) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(object));
}
async function body(req) {
  let bytes=0; const chunks=[];
  for await (const chunk of req) { bytes+=chunk.length;if(bytes>65536)throw new Error('Input exceeds 64 KB.');chunks.push(chunk); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function createServer({fetchImpl=fetch, model=process.env.GK_RESEARCH_MODEL || 'qwen2.5:7b', root=ROOT}={}) {
  if(!MODELS.has(model))throw new Error('Choose an approved local model: qwen2.5:3b or qwen2.5:7b.');
  let busy=false;
  async function installed() {
    const response=await fetchImpl(MODEL_URL+'/api/tags',{signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!response.ok)throw new Error('Local model service unavailable.');
    const data=await response.json();
    return Array.isArray(data.models)&&data.models.some(x=>x.name===model || x.model===model);
  }
  return http.createServer(async (req,res)=>{
    const port=req.socket.localPort;
    const validHosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
    if(!validHosts.has(req.headers.host)){json(res,403,{error:'Loopback requests only.'});return;}
    let p;try{p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch{json(res,400,{error:'Invalid path.'});return;}
    if(req.method==='GET'&&p==='/api/research/health') {
      try{json(res,200,{ready:await installed(),model});}catch{json(res,200,{ready:false,model,error:'Start Ollama and install the selected local model.'});}
      return;
    }
    if(p==='/api/research/draft') {
      if(req.method!=='POST'){json(res,405,{error:'POST required.'});return;}
      if(req.headers.origin!=='http://'+req.headers.host||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){json(res,403,{error:'Same-origin JSON requests only.'});return;}
      if(busy){json(res,429,{error:'Another draft is being generated. Please wait.'});return;}
      busy=true;
      const controller=new AbortController();
      res.once('close',()=>{if(!res.writableEnded)controller.abort();});
      const timer=setTimeout(()=>controller.abort(),240000);
      try {
        let input;try{input=prepareInput(await body(req));}catch(error){json(res,400,{error:error.message});return;}
        if(!await installed()){json(res,503,{error:'Install the selected local model in Ollama before drafting.'});return;}
        const response=await fetchImpl(MODEL_URL+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages:buildMessages(input),stream:false,options:{temperature:0.2,num_ctx:8192,num_predict:2600}}),signal:controller.signal,redirect:'error'});
        if(!response.ok)throw new Error('Model request failed.');
        const data=await response.json();
        json(res,200,{model,...reviewDraft(data.message?.content,input,data.done_reason==='length')});
      }catch(error){if(!res.destroyed)json(res,502,{error:'Local generation failed. Check Ollama, available memory and model installation; try a shorter section.'});}
      finally{clearTimeout(timer);busy=false;}
      return;
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){json(res,405,{error:'Method not allowed.'});return;}
    if(p==='/'||p==='/research') {res.writeHead(302,{Location:'/research/'});res.end();return;}
    if(p==='/research/')p='/research/index.html';
    if(p!=='/logo.png'&&!/^\/research\/(?:[a-z0-9-]+\.(?:html|js|css)|assets\/[a-z0-9-]+\.(?:webp|png|jpe?g))$/i.test(p)){json(res,404,{error:'Not found.'});return;}
    try{
      const absolute=await fs.realpath(path.join(root,p));
      const base=await fs.realpath(root);
      if(!absolute.startsWith(base+path.sep))throw new Error('Forbidden.');
      const contents=await fs.readFile(absolute);
      res.writeHead(200,{'Content-Type':MIME[path.extname(absolute).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
      res.end(req.method==='HEAD'?undefined:contents);
    }catch{json(res,404,{error:'Not found.'});}
  });
}
if(require.main===module){
  const port=Number(process.env.PORT||8000);
  const server=createServer();
  server.listen(port,'127.0.0.1',()=>console.log('GeoKloud local research workspace: http://127.0.0.1:'+port+'/research/paper.html'));
}
module.exports={createServer};
