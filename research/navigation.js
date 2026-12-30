(function(){
 const menu=document.querySelector('.tools-menu');
 if(!menu)return;
 document.addEventListener('click',event=>{
  if(!menu.contains(event.target))menu.open=false;
 });
 document.addEventListener('focusin',event=>{
  if(!menu.contains(event.target))menu.open=false;
 });
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.open){
   menu.open=false;
   menu.querySelector('summary').focus();
  }
 });
 menu.addEventListener('wheel',event=>event.stopPropagation());
})();
