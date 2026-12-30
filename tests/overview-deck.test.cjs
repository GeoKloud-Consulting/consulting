const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../research"),html=fs.readFileSync(path.join(root,"index.html"),"utf8"),css=fs.readFileSync(path.join(root,"overview.css"),"utf8"),js=fs.readFileSync(path.join(root,"overview-deck.js"),"utf8");
test("overview uses six navigable snap destinations and progressive mobile fallback",()=>{
  assert.match(html,/<html[^>]*class="overview-deck"/);
  const ids=Array.from(html.matchAll(/<(?:section|div|footer)[^>]*id="([^"]+)"[^>]*\bdata-slide(?:\s|>)/g),m=>m[1]);
  assert.deepEqual(ids,["overview-intro","capabilities","studio","featured","ecosystem","research-footer"]);
  for(const id of ids)assert.match(html,new RegExp('href="#'+id+'" data-slide-link'));
  assert.match(html,/src="overview-deck.js" defer/);
  assert.match(css,/min-width: 980px\) and \(min-height: 650px\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(css,/scroll-snap-type: y mandatory/);assert.match(css,/scroll-snap-stop: always/);
  assert.match(css,/position: sticky/);
  for(const name of ["tools","planner","doi","imagery","similarity","map","capabilities","approach","enquiry"]){
    assert.doesNotMatch(fs.readFileSync(path.join(root,name+".html"),"utf8"),/overview-deck/);
  }
});
function simulate({enabled=true,oversized=false}={}){
  const handlers={},mediaHandlers={},properties=new Map(),links=[],calls=[],heights=[oversized?910:718,718,718,718,718,718];
  let t=0,frame;
  const ids=["overview-intro","capabilities","studio","featured","ecosystem","research-footer"];
  let top=82;const slides=ids.map((id,i)=>{
    const start=top;top+=heights[i];
    const attrs=new Map();attrs.set("href","#"+id);
    links.push({getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)});
    return {id,hasAttribute:k=>k==="data-slide-edge"&&i===5,getBoundingClientRect:()=>({top:start-window.scrollY,height:heights[i]})};
  });
  const root={scrollHeight:top,clientHeight:800,style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)}};
  const mode={matches:enabled,addEventListener:(n,fn)=>mediaHandlers[n]=fn};
  const header={getBoundingClientRect:()=>({height:82})};
  const document={documentElement:root,body:{},querySelector:()=>header,querySelectorAll:s=>s==="[data-slide]"?slides:links};
  const window={scrollY:0,innerHeight:800,innerWidth:1280,
    matchMedia:()=>mode,performance:{now:()=>t},requestAnimationFrame:fn=>{frame=fn;return 1;},
    scrollTo(options){calls.push(options);this.scrollY=options.top;},
    addEventListener(n,fn,opts){handlers[n]={fn,opts};},
    getComputedStyle:()=>({overflowY:"auto"})};
  vm.runInNewContext(js,{window,document,Date,Math});
  function wheel(deltaY,{dt=0,...options}={}){
    t+=dt;
    const event={deltaY,deltaX:0,deltaMode:0,cancelable:true,target:document.body,prevented:false,preventDefault(){this.prevented=true;},...options};
    handlers.wheel.fn(event);return event.prevented;
  }
  return {window,mode,mediaHandlers,properties,links,calls,handlers,wheel,flush(){if(frame){const fn=frame;frame=null;fn();}}};
}
test("one wheel burst moves exactly one slide and the next gesture can move again",()=>{
  const e=simulate();e.flush();assert.equal(e.properties.get("--overview-header-height"),"82px");
  assert.equal(e.wheel(110),true);assert.equal(e.calls.length,1);assert.equal(e.calls[0].top,718);assert.equal(e.calls[0].behavior,"smooth");
  assert.equal(e.wheel(80,{dt:35}),true);assert.equal(e.wheel(50,{dt:35}),true);assert.equal(e.calls.length,1);
  e.handlers.scroll.fn();e.flush();assert.equal(e.links[1].getAttribute("aria-current"),"location");assert.equal(e.links[0].getAttribute("aria-current"),undefined);
  assert.equal(e.wheel(110,{dt:700}),true);assert.equal(e.calls[1].top,1436);
  assert.equal(e.wheel(-110,{dt:700}),true);assert.equal(e.calls[2].top,718);
});
test("small viewports, reduced motion, horizontal gestures and zoom retain native behavior",()=>{
  const e=simulate({enabled:false});assert.equal(e.wheel(100),false);assert.equal(e.calls.length,0);
  e.mode.matches=true;e.mediaHandlers.change();
  assert.equal(e.wheel(100,{ctrlKey:true}),false);
  assert.equal(e.wheel(100,{deltaX:200}),false);
  assert.equal(e.wheel(100,{shiftKey:true}),false);
  e.mode.matches=false;e.mediaHandlers.change();assert.equal(e.properties.has("--overview-header-height"),false);
  assert.equal(e.wheel(100),false);
});
test("tall slides and nested scroll areas remain scrollable without skipping content",()=>{
  const big=simulate({oversized:true});assert.equal(big.wheel(100),false);assert.equal(big.calls.length,0);
  const e=simulate();const nested={clientHeight:100,scrollHeight:450,scrollTop:0,getBoundingClientRect:()=>({}),parentElement:null};
  assert.equal(e.wheel(100,{target:nested}),false);assert.equal(e.calls.length,0);
  assert.equal(e.wheel(100,{target:{closest:()=>({})}}),false);
});
test("each Overview destination is reachable by wheel in both directions",()=>{
  const e=simulate();e.flush();
  for(const i of [1,2,3,4,5,4,3,2,1,0]){
    e.wheel(i*718>e.window.scrollY?110:-110,{dt:900});
    e.handlers.scroll.fn();e.flush();
    assert.equal(e.window.scrollY,i*718);
    assert.equal(e.links[i].getAttribute("aria-current"),"location");
  }
});
