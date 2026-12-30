const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const M=require('../research/methods'),B=require('../research/brief'),E=require('../research/brief-export');
const read=name=>fs.readFileSync(path.join(__dirname,'../research',name),'utf8');
const input={focus:'Urban land use',question:'Assess built-up expansion, vegetation loss, surface temperature and flood risk',area:'Abuja, Nigeria',period:'2000–2025',deliverable:'Maps & technical report',bbox:'7.1,8.8,7.6,9.3'};
const plan=M.design(input),b=B.build(input,plan);
test('Abuja brief uses dates, subject-specific calculations and data access',()=>{
 assert.equal(B.sections(plan,b).length,11);
 assert.ok(b.data.some(d=>d.title==='Landsat 5 TM'&&d.years==='2000–2012'));
 assert.ok(b.data.some(d=>d.title.startsWith('Landsat 9')&&d.years==='2021–2025'));
 assert.ok(b.data.every(d=>d.url.startsWith('https:')&&d.scale&&d.years&&d.use));
 for(const term of ['NDVI','NDBI','0.00341802','Exposure share'])assert.match(b.formulas.join(' '),new RegExp(term));
 assert.ok(b.available.includes('NDVI'));
 const old={...input,period:'1990–2000'},other=B.build(old,M.design(old));
 assert.equal(other.available.length,0);
 assert.ok(!other.data.some(d=>/Landsat [89]|Sentinel/.test(d.title)));
});
test('qualitative and mixed methods use appropriate evidence and avoid spatial script defaults',()=>{
 const social={...input,focus:'Social sciences',question:'Compare household surveys with interviews',bbox:''};
 const d=B.build(social,M.design(social));
 assert.match(d.stats.join(' '),/coding/);
 assert.match(d.formulas.join(' '),/Weighted proportion/);
 assert.doesNotMatch(d.formulas.join(' '),/NDVI|pixel/);
 assert.equal(d.available.length,0);
});
test('literature lookup submits only the reviewed query and excludes duplicate or invalid DOIs',async()=>{
 const records=await B.search('Abuja & land',undefined,async (url,options)=>{
  assert.deepEqual([...url.searchParams.keys()],['query.bibliographic','rows']);
  assert.equal(url.searchParams.get('query.bibliographic'),'Abuja & land');
  assert.equal(options.credentials,'omit');
  return {ok:true,json:async()=>({message:{items:[
   {title:['Test'],DOI:'10.1234/Foo'},{title:['Duplicate'],DOI:'10.1234/foo'},
   {title:['Bad'],DOI:'javascript:alert(1)'},null
  ]}})};
 });
 assert.equal(records.length,1);
 assert.equal(records[0].url,'https://doi.org/10.1234/foo');
 await assert.rejects(B.search('test',undefined,async()=>({ok:false})));
});
test('document and PDF containers contain a diagram and valid offsets',async()=>{
 const img={width:100,height:100,toDataURL:()=> 'data:image/png;base64,AAAA'};
 const doc=Buffer.from(E.word('A & B <test>',B.sections(plan,b),img));
 assert.ok(doc.includes('word/media/workflow.png'));assert.ok(doc.includes('A &amp; B &lt;test&gt;'));
 const ctx={fillRect(){},drawImage(){},fillText(){},measureText:s=>({width:s.length*13})};
 const pdf=await E.pdf('Test',B.sections(plan,b),img,{...img,getContext:()=>ctx});
 const data=Buffer.from(await pdf.arrayBuffer()).toString('latin1');
 assert.ok(data.startsWith('%PDF-1.4'));
 const x=Number(data.match(/startxref\n(\d+)/)[1]);
 assert.equal(data.slice(x,x+4),'xref');
 const offsets=[...data.matchAll(/(\d{10}) 00000 n /g)];
 offsets.forEach(([_,n],i)=>assert.ok(data.slice(+n).startsWith((i+1)+' 0 obj')));
});
test('all tool transfers are one-use, limited by time and never auto-submit',()=>{
 for(const tool of ['discovery','scripts','imagery','integrity','map']){
  const html=read(tool+'.html'),fields={};
  assert.match(html,/src="brief-context.js"/);
  for(const [,key] of html.matchAll(/\bid="([^"]+)"/g))fields[key]={value:'',options:[{value:'2025'}],dispatchEvent(e){assert.notEqual(e.type,'submit');}};
  const record={tool,input,metric:'NDVI',year:2025,refs:[{citation:'Test',url:'https://doi.org/10.1234/a'}],query:'Urban land',expires:Date.now()+60000};
  let removed=false;
  const context={Event,location:{hash:'#gk-brief-'+'a'.repeat(36),pathname:'/research/'+tool+'.html'},
   sessionStorage:{getItem(){return JSON.stringify(record);},removeItem(){removed=true;}},
   document:{getElementById:k=>fields[k],createElement:()=>({append(){}}),querySelector:()=>({after(){}})}};
  const run=()=>vm.runInNewContext(read('brief-context.js'),context);
  run();assert.ok(removed);
  const key={scripts:'box',imagery:'bbox',map:'map-title',discovery:'topic',integrity:'refs'}[tool];
  assert.ok(fields[key].value,tool);
  if(tool==='scripts')assert.equal(fields.metric.value,'NDVI');
  if(tool==='imagery')assert.equal(fields.collection.value,'landsat-c2-l2');
  fields[key].value='';record.expires=1;run();assert.equal(fields[key].value,'');
 }
});
test('every supported method has a specific objective and interpretation guide',()=>{
 for(const [name] of M.presets){
  const result=B.build(input,{matched:[name],tags:[],datasets:[]});
  assert.doesNotMatch(result.objectives[0],/Document evidence for/);
  assert.ok(result.formulas.length&&result.stats.length&&result.software.length,name);
 }
});

test('urban hydrology and flood risk connect two evidence paths and keep land change conditional',()=>{
 const focus='Urban Hydrology, Flood Risk Assessment & Geospatial Intelligence';
 for(const question of ['Map flood risk','Investigate land use change and flood risk']){
  const study={...input,focus,question},p=M.design(study),d=B.build(study,p);
  const methods=p.matched;
  assert.ok(methods.includes('Urban hydrology'));
  assert.ok(methods.indexOf('Flood hazard assessment')>methods.indexOf('Urban hydrology'));
  assert.ok(methods.indexOf('Flood risk assessment')>methods.indexOf('Exposure analysis'));
  assert.equal(methods.includes('Land-cover classification'),question.includes('land use'));
  assert.equal(d.diagram.hazard.some(t=>t.includes('impervious')),question.includes('land use'));
  assert.match(d.diagram.hazard.join(' '),/runoff.*depth.*observed flooding/);
  assert.match(d.diagram.impacts.join(' '),/vulnerability/);
  assert.match(d.diagram.finish.join(' '),/likelihood.*mitigation/);
  assert.match(p.sources.join(' '),/sub-hourly/);
  assert.match(p.checks.join(' '),/separate events/);
  assert.match(B.sections(p,d)[6][1].join(' '),/risk using likelihood/);
 }
});
test('exposure, reviews and general flood risk do not automatically require urban drainage modelling',()=>{
 for(const focus of ['Flood extent and exposure','Systematic review of urban hydrology','Flood risk assessment']){
  const study={...input,focus,question:'Compare two regions'},p=M.design(study);
  assert.ok(!p.matched.includes('Urban hydrology'));
  assert.equal(p.matched.includes('Flood risk assessment'),focus==='Flood risk assessment');
 }
});
