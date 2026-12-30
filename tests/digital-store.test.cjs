const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync('research/'+f,'utf8');
test('five export services open a scoped enquiry with no map contents',()=>{
 const map=read('map.html'),S=require('../research/suite.js');
 assert.equal(Object.keys(S.mapServices).length,5);
 assert.match(map,/id="map-export"[^>]*>Export map →<\/button><details class="map-support">/);
 for(const [key,[name,area,scope]] of Object.entries(S.mapServices)){
  assert.ok(map.includes('target="_blank" rel="noopener noreferrer" href="enquiry.html?quote='+key+'"'));
  const fields={'service-request':{},project:{value:''},'enquiry-service':{}};
  vm.runInNewContext(read('suite-ui.js'),{GKSuite:S,URLSearchParams,location:{search:'?quote='+key},document:{getElementById:id=>fields[id]}});
  assert.equal(fields['enquiry-service'].value,area);
  assert.ok(fields.project.value.includes(scope));assert.ok(fields.project.value.includes(name.toLowerCase()));
 }
});
test('free products have files and the shop exposes no paid archives',()=>{
 const html=read('store.html');
 const links=[...html.matchAll(/href="(samples\/[a-z.-]+)" download/g)];
 assert.equal(links.length,3);
 for(const [,link] of links){
  assert.ok(read(link).length>100);
  assert.ok(fs.readFileSync('worker/stage.cjs','utf8').includes(link.slice(8)));
 }
 assert.doesNotMatch(html,/href="[^"]+\.zip"/i);
 for(const file of ['index.html','tools.html','map.html'])assert.ok(read(file).includes('href="store.html"'));
});
test('selection persists across filters and drafts request only the chosen packs',()=>{
 function element(){
  return {dataset:{},children:[],append(v){this.children.push(v);},replaceChildren(){this.children=[];},setAttribute(){},focus(){},querySelector(){return this.children[0];}};
 }
 const fields={},get=id=>fields[id]??=element(),items=['maps','field','review'].map((product,i)=>{
  const button=element();return {dataset:{product},querySelector:s=>s==='.pick'?button:{textContent:['Map layouts','Field operations','Evidence review'][i]}};
 });
 const filters=['all','field'].map(filter=>({dataset:{filter},setAttribute(){}}));
 let stored='["invalid"]';
 const sandbox={document:{getElementById:get,querySelector:get,querySelectorAll:s=>s==='[data-product]'?items:filters,createElement:element},localStorage:{getItem:()=>stored,setItem:(k,v)=>stored=v}};
 get('usage').value='Individual';vm.runInNewContext(read('store.js'),sandbox);
 assert.ok(get('contact-options').hidden);
 items[0].querySelector('.pick').onclick();filters[1].onclick();assert.ok(items[0].hidden);
 items[1].querySelector('.pick').onclick();
 assert.deepEqual(JSON.parse(stored),['maps','field']);
 const body=new URL(get('email').href).searchParams.get('body');
 assert.match(body,/Map layouts.*Field operations/s);assert.doesNotMatch(body,/Evidence review/);
 assert.equal(new URL(get('whatsapp').href).searchParams.get('text'),body);
 vm.runInNewContext(read('store.js'),sandbox);assert.equal(get('selection').children.length,2);
 items[1].querySelector('.pick').onclick();assert.doesNotMatch(get('message').textContent,/Field operations/);
});
