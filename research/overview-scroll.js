"use strict";
// Progressive enhancement: native scrolling and focus remain untouched.
(function(){
  const win=window;
  if(typeof win.requestAnimationFrame!=="function")return;
  const scenes=Array.from(document.querySelectorAll("[data-scene]")).map(section=>({
    section,image:section.querySelector("[data-scene-image]"),previous:null,entered:false
  })).filter(scene=>scene.image);
  if(!scenes.length)return;
  const motion=typeof win.matchMedia==="function"?win.matchMedia("(prefers-reduced-motion: reduce)"):{matches:false};
  let frame=null;
  function reset(){
    if(frame!==null){win.cancelAnimationFrame(frame);frame=null;}
    for(const scene of scenes){
      scene.image.style.removeProperty("--scene-offset");
      scene.section.classList.remove("scene-active","scene-entered");
      scene.previous=null;
      scene.entered=false;
    }
  }
  function update(){
    frame=null;
    if(motion.matches){reset();return;}
    const vh=win.innerHeight||document.documentElement.clientHeight;
    if(!vh)return;
    const travel=win.innerWidth<=740?32:win.innerWidth<=980?60:88;
    // Read geometry first, then update only visible, compositor-friendly image transforms.
    const measured=scenes.map(scene=>({scene,rect:scene.section.getBoundingClientRect()}));
    for(const {scene,rect} of measured){
      const visible=rect.top<vh&&rect.bottom>0;
      scene.section.classList.toggle("scene-active",visible);
      if(!visible)continue;
      const centre=rect.top+rect.height/2;
      const relative=Math.max(-1,Math.min(1,(vh/2-centre)/((vh+rect.height)/2)));
      const offset=Math.round(relative*travel*10)/10;
      if(offset!==scene.previous){
        scene.image.style.setProperty("--scene-offset",offset+"px");
        scene.previous=offset;
      }
      const visiblePixels=Math.min(vh,rect.bottom)-Math.max(0,rect.top);
      if(!scene.entered&&visiblePixels>=Math.min(120,rect.height*.18)){
        scene.entered=true;
        scene.section.classList.add("scene-entered");
      }
    }
  }
  function schedule(){
    if(motion.matches||frame!==null)return;
    frame=win.requestAnimationFrame(update);
  }
  function onMotionChange(){if(motion.matches)reset();else schedule();}
  if(typeof motion.addEventListener==="function")motion.addEventListener("change",onMotionChange);
  else if(typeof motion.addListener==="function")motion.addListener(onMotionChange);
  win.addEventListener("scroll",schedule,{passive:true});
  win.addEventListener("resize",schedule,{passive:true});
  win.addEventListener("load",schedule,{once:true});
  schedule();
})();
