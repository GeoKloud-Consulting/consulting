"use strict";
// Desktop-style section paging; ordinary scrolling remains the fallback.
(function(){
  const win=window,root=document.documentElement;
  if(typeof win.matchMedia!=="function"||typeof win.requestAnimationFrame!=="function")return;
  const mode=win.matchMedia("(min-width: 980px) and (min-height: 650px) and (prefers-reduced-motion: no-preference)");
  const header=document.querySelector(".site-header");
  const slides=Array.from(document.querySelectorAll("[data-slide]"));
  const links=Array.from(document.querySelectorAll("[data-slide-link]"));
  if(!header||slides.length<2)return;
  let lastWheel=-Infinity,held=false,movingUntil=0,frame=null;
  const now=()=>typeof win.performance?.now==="function"?win.performance.now():Date.now();
  const position=()=>win.scrollY??root.scrollTop??0;
  function headerHeight(){return Math.round(header.getBoundingClientRect().height);}
  function geometry(){
    const current=position(),hh=headerHeight(),viewport=win.innerHeight||root.clientHeight;
    const max=Math.max(0,root.scrollHeight-viewport);
    return {current,usable:Math.max(0,viewport-hh),slides:slides.map(element=>{
      const rect=element.getBoundingClientRect();
      const target=element.hasAttribute("data-slide-edge")?max:Math.min(max,Math.max(0,current+rect.top-hh));
      return {element,target,height:rect.height};
    })};
  }
  function nearest(g){
    return g.slides.reduce((best,slide,i)=>Math.abs(slide.target-g.current)<Math.abs(g.slides[best].target-g.current)?i:best,0);
  }
  function mark(){
    frame=null;
    if(!mode.matches)return;
    const g=geometry(),id=g.slides[nearest(g)].element.id;
    for(const link of links){
      if(link.getAttribute("href")==="#"+id)link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    }
  }
  function refresh(){
    if(!mode.matches){
      root.style.removeProperty("--overview-header-height");
      held=false;lastWheel=-Infinity;movingUntil=0;
      return;
    }
    const height=headerHeight();
    if(height>0)root.style.setProperty("--overview-header-height",height+"px");
    schedule();
  }
  function schedule(){
    if(!mode.matches||frame!==null)return;
    frame=win.requestAnimationFrame(mark);
  }
  function editableOrNestedScroller(target,direction){
    if(target?.closest?.("input, textarea, select, [contenteditable]"))return true;
    // Preserve a nested scrollable region until it reaches the requested edge.
    for(let el=target;el&&el!==root&&el!==document.body;el=el.parentElement){
      if(!el.getBoundingClientRect||!el.clientHeight||el.scrollHeight<=el.clientHeight+2)continue;
      const overflow=win.getComputedStyle(el).overflowY;
      if(!["auto","scroll","overlay"].includes(overflow))continue;
      if(direction>0?el.scrollTop+el.clientHeight<el.scrollHeight-2:el.scrollTop>2)return true;
    }
    return false;
  }
  function wheel(event){
    if(!mode.matches||!event.cancelable||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(!event.deltaY||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    if(event.deltaMode===0&&Math.abs(event.deltaY)<4)return;
    const direction=event.deltaY>0?1:-1;
    if(editableOrNestedScroller(event.target,direction))return;
    const time=now();
    // Trackpad inertia and repeated events from one gesture must not skip slides.
    if(time-lastWheel>180)held=false;
    lastWheel=time;
    if(held||time<movingUntil){event.preventDefault();return;}
    const g=geometry(),i=nearest(g),from=g.slides[i],next=g.slides[i+direction];
    // Let native scroll-snap handle tall content, never skipping unread material.
    if(!next||g.usable<=0||from.height>g.usable+24||Math.abs(from.target-g.current)>28)return;
    if(Math.abs(next.target-g.current)<12)return;
    event.preventDefault();
    held=true;movingUntil=time+580;
    win.scrollTo({top:next.target,behavior:"smooth"});
  }
  win.addEventListener("wheel",wheel,{passive:false});
  win.addEventListener("scroll",schedule,{passive:true});
  win.addEventListener("resize",refresh,{passive:true});
  if(typeof mode.addEventListener==="function")mode.addEventListener("change",refresh);
  else if(typeof mode.addListener==="function")mode.addListener(refresh);
  if(typeof win.ResizeObserver==="function")new win.ResizeObserver(refresh).observe(header);
  refresh();
})();
