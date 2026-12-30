const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const F=require('../research/flood'),UI=require('../research/flood-ui'),core=require('../research/core');
test('year screen includes both ends, two independent baseline periods and no skipped days',()=>{
 const windows=F.windows('2025-01-01','2025-12-31');
 assert.equal(windows.length,8);
 assert.equal(windows[0].start,'2024-11-02');
 assert.equal(windows[1].end,'2024-12-31');
 assert.equal(windows.at(-1).end,'2025-12-31');
 for(let i=1;i<windows.length;i++)assert.equal(Date.parse(windows[i].start)-Date.parse(windows[i-1].end),86400000);
 assert.equal(F.windows('2024-02-29','2024-02-29').length,3);
});
test('two clear land observations required, water seen before and masked points stay separate',()=>{
 const g=F.grid([7,8,8,9],10);
 const first=Array(100).fill(4),second=Array(100).fill(5),current=Array(100).fill(6);
 first[1]=6;second[2]=6;current[3]=9;first[4]=0;second[5]=3;current[6]=4;
 const r=F.compare(g,first,second,current);
 assert.deepEqual([...r.mask.slice(0,7)],[3,2,2,0,0,0,1]);
 assert.equal(r.count,97);assert.ok(g.total>12000&&g.total<12500);
 assert.ok(Math.abs(r.added+r.existing+g.weights[6]-r.valid)<1e-6);
 assert.equal(F.compare(g,first,second,first).added,0);
 const empty=F.compare(g,first,second,Array(100).fill(0));
 assert.equal(empty.added,null);
 const csv=UI.csv({rows:[{...empty,start:'2025-01-01',end:'2025-01-03',sources:[]}],bbox:[7,8,8,9],baselineStart:'2024-11-02',baselineEnd:'2024-12-31',g,sources:[]});
 assert.match(csv,/0\.000,,$|0\.000,,,$/);
});
test('only dated public SCL assets from the correct collection are accepted',()=>{
 const f={id:'S2A_32PLQ_20251231_0_L2A',collection:'sentinel-2-l2a',bbox:[7,8,8,9],properties:{datetime:'2025-12-31T00:00:00Z','eo:cloud_cover':4},
  assets:{scl:{href:'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/P/LQ/2025/12/SCL.tif'}}};
 const items=F.candidates([f,{...f,assets:{scl:{href:'https://example.com/bad.tif'}}},{...f,collection:'wrong'}],{start:'2025-01-01',end:'2025-12-31'},core);
 assert.equal(items.length,1);
});
test('overlapping scenes fill cloud gaps without double counting or overriding clear pixels',async()=>{
 const g=F.grid([7,8,8,9],10),items=[1,2].map(n=>({id:'tile'+n,cloud:n,bbox:[7,8,8,9]}));
 const out=await F.mosaic(g,items,new AbortController().signal,{left:1},async(item,ids,g,values)=>{
  const take=item.cloud===1?ids.slice(0,50):ids;
  for(const i of take)values[i]=item.cloud===1?4:6;
  return take.length;
 });
 assert.equal(out.sources.length,2);assert.equal(out.values.filter(v=>v===4).length,50);
 assert.equal(out.values.filter(v=>v===6).length,50);
});
test('About describes the branches and standalone Copilot launches from other research pages',()=>{
 const about=fs.readFileSync('research/about.html','utf8');
 assert.match(about,/Our branches/);assert.match(about,/GeoKloud Academy/);
 assert.doesNotMatch(about,/team|staff profiles/i);
 for(const name of fs.readdirSync('research').filter(s=>s.endsWith('.html'))){
  const html=fs.readFileSync('research/'+name,'utf8');
  if(!html.includes('Research centre navigation'))continue;
  assert.match(html,/href="about.html"[^>]*>About us/);
  assert.equal(html.includes('class="pilot-launch" href="copilot.html" target="_blank" rel="noopener noreferrer"'),name!=='copilot.html',name);
 }
});
test('full year processes six windows and preserves missing intervals in the CSV',async()=>{
 const vm=require('node:vm'),bbox=[7,8,7.002,8.002];
 const windows=F.windows('2025-01-01','2025-12-31');
 const context=vm.createContext({URL,AbortSignal,GKResearch:core,
  GKRaster:{library:async()=>{},projection:()=>({forward:p=>p}),grid:()=>({left:7,right:7.002,top:8.002,bottom:8})},
  GeoTIFF:{fromArrayBuffer:async data=>({getImage:async()=>({getWidth:()=>12,getHeight:()=>12,getSamplesPerPixel:()=>1,
   readRasters:async()=>new Uint8Array(144).fill(data)})})},
  fetch:async url=>{
   if(typeof url==='string'){
    const i=Number(url.match(/(\d+)\.tif/)[1]);
    return {ok:true,headers:{get:()=>null},arrayBuffer:async()=>({byteLength:100,valueOf:()=>i===3?6:4})};
   }
   const stamp=url.searchParams.get('datetime').slice(0,10),i=windows.findIndex(w=>w.start===stamp);
   return {ok:true,json:async()=>({features:i===4?[]:[{bbox,id:'S2A_TEST_'+i,collection:'sentinel-2-l2a',
    properties:{datetime:stamp,'eo:cloud_cover':0},assets:{scl:{href:'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'+i+'.tif'}}}]})};
  }});
 vm.runInContext(fs.readFileSync('research/flood.js','utf8'),context);
 const result=await context.GKFlood.analyse({start:'2025-01-01',end:'2025-12-31',bbox},new AbortController().signal,()=>{});
 assert.equal(result.rows.length,6);
 assert.equal(result.rows[0].added,0);
 assert.equal(result.rows[1].added,result.g.total);
 assert.equal(result.rows[2].added,null);
 assert.equal(UI.csv(result).split('\n').length,7);
});
