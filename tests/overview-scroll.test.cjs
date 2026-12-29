const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../research");
const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
const css=fs.readFileSync(path.join(root,"overview.css"),"utf8");
const script=fs.readFileSync(path.join(root,"overview-scroll.js"),"utf8");

test("only Overview has three distinct image chapters with visible content and a source disclosure",()=>{
  const scenes=html.match(/<section[^>]+\bdata-scene>[\s\S]*?<\/section>/g);
  assert.equal(scenes.length,3);
  const sources=new Set();
  for(const scene of scenes){
    const img=scene.match(/<img data-scene-image src="([^"]+)" alt=""/);
    assert.ok(img,"local decorative image present");
    assert.ok(fs.existsSync(path.join(root,img[1])),img[1]);
    assert.doesNotMatch(scene,/class="scene-credit"/);
    assert.match(scene,/data-scene-content/);
    sources.add(img[1]);
  }
  assert.equal(sources.size,3);
  assert.match(fs.readFileSync(path.join(root,"approach.html"),"utf8"),/decorative, generated aerial illustrations, not measured satellite observations/);
  assert.match(scenes[0],/fetchpriority="high"/);
  assert.doesNotMatch(scenes[0],/loading="lazy"/);
  assert.match(scenes[1],/loading="lazy"/);
  assert.match(scenes[2],/loading="lazy"/);
  assert.match(html,/href="#studio"/);
  assert.match(html,/src="overview-scroll.js" defer/);
  for(const name of ["capabilities","tools","planner","doi","imagery","similarity","map","approach","enquiry"]){
    const page=fs.readFileSync(path.join(root,name+".html"),"utf8");
    assert.doesNotMatch(page,/overview-scroll\.js|overview\.css|data-scene-image/);
  }
  assert.match(css,/prefers-reduced-motion:\s*reduce/);
  assert.match(css,/scroll-snap-type:\s*y\s+mandatory/);
  assert.doesNotMatch(css,/background-attachment:\s*fixed/);
});

function environment({reduce=false,width=1280}={}){
  let frame=null,frameNumber=0;
  const listeners={},mediaListeners={};
  const scenePositions=[0,720,1440];
  const sections=scenePositions.map(top=>{
    const classes=new Set(),style=new Map();
    const image={style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)}};
    const section={top,classes,style,querySelector:()=>image,getBoundingClientRect(){return {top:this.top,bottom:this.top+720,height:720};},
      classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),add:name=>classes.add(name),remove:(...names)=>names.forEach(n=>classes.delete(n))}};
    return section;
  });
  const media={matches:reduce,addEventListener:(n,fn)=>mediaListeners[n]=fn};
  const window={innerHeight:800,innerWidth:width,matchMedia:()=>media,
    requestAnimationFrame(fn){frame=fn;return ++frameNumber;},
    cancelAnimationFrame(){frame=null;},
    addEventListener(name,fn,opts){listeners[name]={fn,opts};}};
  const document={querySelectorAll:()=>sections,documentElement:{clientHeight:800}};
  vm.runInNewContext(script,{window,document,Math});
  return {window,media,mediaListeners,sections,listeners,flush(){if(frame){const fn=frame;frame=null;fn();}},hasFrame:()=>!!frame};
}
test("scroll targets background motion only, uses a passive scroll listener and coalesces frames",()=>{
  const env=environment();
  env.flush();
  const before=env.sections[0].style.get("--scene-offset");
  assert.ok(before);
  assert.equal(env.listeners.scroll.opts.passive,true);
  assert.equal(env.sections[0].classes.has("scene-entered"),true);
  assert.equal(env.sections[2].style.has("--scene-offset"),false);
  env.sections.forEach(s=>s.top-=300);
  env.listeners.scroll.fn();env.listeners.scroll.fn();
  assert.equal(env.hasFrame(),true);
  env.flush();
  const after=env.sections[0].style.get("--scene-offset");
  assert.notEqual(before,after);
  assert.ok(Math.abs(parseFloat(after))<=88);
  assert.equal(env.hasFrame(),false);
});
test("mobile travel is bounded and reduced-motion removes the transforms",()=>{
  const env=environment({width:390});env.flush();
  env.sections[0].top=-660;env.listeners.scroll.fn();env.flush();
  assert.ok(Math.abs(parseFloat(env.sections[0].style.get("--scene-offset")))<=32);
  env.media.matches=true;env.mediaListeners.change();
  for(const section of env.sections){assert.equal(section.style.has("--scene-offset"),false);assert.equal(section.classes.has("scene-entered"),false);}
  env.listeners.scroll.fn();assert.equal(env.hasFrame(),false);
  const reduced=environment({reduce:true});
  assert.equal(reduced.hasFrame(),false);
  reduced.flush();
  assert.equal(reduced.sections[0].style.has("--scene-offset"),false);
});

