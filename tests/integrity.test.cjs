const test=require('node:test'),assert=require('node:assert/strict');
const I=require('../research/integrity.js'),core=require('../research/core.js'),M=require('../research/manuscript.js');
const manuscript='Rain [1,3–5]. Other [R2].\nREFERENCES\n[1] Ada, J. (2020).\n Rain in Nigeria.\n https://doi.org/10.1234/a.\n[2] Ogbonna, B. (2019).\n[2] Duplicate.\n[7] Another.';
test('split, grouped IEEE keys, wrapped references, duplicates and uncited items',()=>{
 const {body,refs}=I.split(manuscript),r=I.audit(body,refs);
 assert.equal(r.style,'ieee');assert.deepEqual(r.missing,['3','4','5']);assert.equal(r.entries.length,4);
 assert.equal(r.entries[0].doi,'10.1234/a');assert.match(r.entries[1].flags.join(),/Repeated/);
 assert.match(r.entries[3].flags.join(),/No matching/);
 assert.equal(I.split('no heading').refs,'');
});
test('Vancouver numbers, implicit lists and unsupported patterns',()=>{
 const r=I.audit('Studies (1-3) and (2024)','A et al.\nB et al.','vancouver');
 assert.equal(r.autoNumber,true);assert.deepEqual(r.missing,['3']);
 assert.match(I.report(I.audit('Text','1. Test','ieee')),/No citations recognised/);
 assert.throws(()=>I.audit('x','','apa'));
 assert.throws(()=>I.audit('x','y','invalid'));
});
test('APA and Harvard narrative, group, year suffix and ambiguity checks',()=>{
 for(const style of ['apa','harvard']){
  const r=I.audit('Ada et al. (2022) and (Nwosu & Lee, 2023a; Doe, 2019).','Ada, J. (2022). First\nAda, L. (2022). Second\nNwosu, T. (2023a). Test',style);
  assert.deepEqual(r.missing,['doe 2019']);assert.match(r.entries[0].flags.join(),/Ambiguous/);
 }
});
const registry={DOI:'10.1234/a',title:['Rain in Nigeria'],author:[{given:'Jules',family:'Ada'}],published:{'date-parts':[[2020]]},'container-title':['Climate']};
const lookup=m=>core.lookupDoi('10.1234/a',async()=>Response.json({message:m}));
test('Crossref notices are distinguished from retracted records and corrections',async()=>{
 for(const [key,kind,expect] of [['updated-by','retraction',/Retraction reported/],['update-to','retraction',/update notice/],['updated-by','correction',/correction/]]){
  const r=I.audit('Rain [1]','[1] Ada. 2020. Rain in Nigeria. 10.1234/a');
  await I.verify(r,()=>lookup({...registry,[key]:[{type:kind,DOI:'10.1234/b'}]}));
  assert.match(I.report(r),expect);assert.equal(r.entries[0].suggestion,undefined);
  if(key==='update-to')assert.doesNotMatch(I.report(r),/Retraction reported/);
 }
});
test('only unique DOI identifiers are passed and replacement requires selection',async()=>{
 const refs='[1] Someone. Other (2018). doi:10.1234/A\n[2] Ada. Rain in Nigeria. 2020. 10.1234/a';
 const r=I.audit('Private text [1-2]',refs);const calls=[];
 await I.verify(r,async doi=>{calls.push(doi);return lookup(registry);});
 assert.deepEqual(calls,['10.1234/a']);assert.match(I.report(r),/first author, year, title/);
 assert.equal(I.bibliography(r),refs);r.entries[0].accepted=true;
 assert.match(I.bibliography(r),/^\[1\] J. Ada/);assert.doesNotMatch(I.report(r),/Private text/);
});
test('registry failures, missing metadata and absent records stay distinct',async()=>{
 const r=I.audit('Test [1–3]','[1] 10.1234/a\n[2] 10.1234/b\n[3] 10.1234/c');
 await I.verify(r,async doi=>{if(doi.endsWith('a'))throw Error();return {state:doi.endsWith('b')?'not_found':'found',registry:'DataCite'};},undefined,undefined,async()=>{});
 assert.match(r.entries[0].lookup,/unavailable/);assert.match(r.entries[1].flags.join(),/Unresolved/);assert.match(r.entries[2].flags.join(),/Incomplete/);
});
test('PDF reconstructs line breaks, file limits and cancellation',async()=>{
 const item=(str,x,y)=>({str,width:8,height:10,transform:[0,0,0,0,x,y]});
 assert.equal(M.pageText([item('My',0,30),item('paper',10,30),item('References',0,10)]),'My paper\nReferences');
 await assert.rejects(M.extract({size:21*1024*1024}),/20 MB/);
 const r=I.audit('Test [1]','[1] 10.1234/a');let active=true;
 await I.verify(r,async()=>{active=false;return {state:'not_found'};},undefined,()=>active);
 assert.equal(r.entries[0].lookup,undefined);
});
test('review form renders results, handles changes and discards a delayed lookup',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const elements=new Map();
 function el(){return {value:'',children:[],classList:{remove(){}},append(...children){this.children.push(...children);},replaceChildren(){this.children=[];},focus(){}};}
 for(const [,id] of fs.readFileSync('research/integrity.html','utf8').matchAll(/\bid="([^"]+)"/g))elements.set(id,el());
 const $=id=>elements.get(id);
 let finish;
 const api={...I,verify:()=>new Promise(done=>{finish=done;})};
 vm.runInNewContext(fs.readFileSync('research/integrity-ui.js','utf8'),{document:{getElementById:$,createElement:el},GKIntegrity:api});
 $('body').value=manuscript;$('style-choice').value='auto';
 const run=()=>$('review-form').onsubmit({preventDefault(){}});
 await run();assert.equal($('entries').children.length,4);assert.equal($('findings').hidden,false);
 $('online').checked=true;const pending=run();
 $('review-form').oninput({target:$('body')});finish();await pending;
 assert.equal($('findings').hidden,true);assert.equal($('entries').children.length,0);
});
