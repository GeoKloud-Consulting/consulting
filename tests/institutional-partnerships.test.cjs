const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync('research/'+f,'utf8');
const html=read('partnerships.html'),js=read('partnerships.js');
function page(){
 const node=()=>({value:'',textContent:'',listeners:{},addEventListener(k,f){this.listeners[k]=f;},focus(){},replaceChildren(){},append(){},removeAttribute(k){delete this[k];}});
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],node()]));
 const form=elements['partner-form'],offers=[...html.matchAll(/name="service" value="([^"]+)" data-prompt="([^"]+)"><span><strong>([^<]+)/g)].map(([,value,prompt,title])=>({...node(),value,dataset:{prompt},closest:()=>({querySelector:()=>({textContent:title})})}));
 const examples=[...html.matchAll(/data-sector="([^"]+)"/g)].map(([,sector])=>({...node(),dataset:{sector},closest:()=>({querySelector:()=>({textContent:'Example '+sector})})}));
 const required=[...html.matchAll(/<(?:input|select|textarea) id="([^"]+)"[^>]* required/g)].map(m=>elements[m[1]]);
 for(const field of required)field.value='Example';
 elements.sector.selectedOptions=[{textContent:'University'}];
 form.querySelectorAll=s=>s==='[required]'?required:offers;form.querySelector=node;
 vm.runInNewContext(js,{document:{getElementById:id=>elements[id],querySelectorAll:()=>examples,createElement:node}});
 return {offers,examples,elements,submit:()=>form.listeners.submit({preventDefault(){}})};
}
test('institutional page is linked and covers eight distinct services and four audiences',()=>{
 for(const file of ['index.html','capabilities.html','enquiry.html','store.html'])assert.match(read(file),/href="partnerships.html"/);
 const {offers,examples}=page();assert.equal(new Set(offers.map(o=>o.value)).size,8);
 assert.deepEqual(examples.map(e=>e.dataset.sector),['university','ngo','government','development']);
 for(const button of examples){button.listeners.click();assert.ok(offers.filter(o=>o.checked).length>=2);}
});
test('brief requires a service, encodes multiple choices and clears outdated links',()=>{
 const {offers,submit,elements:e,examples}=page();
 submit();assert.match(e.error.textContent,/at least one/);
 e.objective.value='Health & water <district>';examples[1].listeners.click();submit();
 const url=new URL(e.send.href);
 assert.equal(url.protocol,'mailto:');assert.equal(url.pathname,'geokloudconsulting@gmail.com');
 assert.equal(url.searchParams.get('body'),e.letter.textContent);
 assert.match(e.letter.textContent,/Health & water <district>/);
 for(const item of offers)assert.equal(e.letter.textContent.includes(item.closest().querySelector().textContent),item.checked);
 e['partner-form'].listeners.input();assert.ok(e.draft.hidden);assert.equal(e.send.href,undefined);
 e.objective.value=' ';submit();assert.ok(e.error.textContent);
 e.objective.value='é'.repeat(600);submit();assert.ok(e.send.hidden);assert.ok(e.letter.textContent.includes(e.objective.value));
});
