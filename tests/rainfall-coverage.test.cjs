const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const W=require('../research/workflows.js');
const day=i=>Date.UTC(2026,0,1+i);
const times=Array.from({length:363},(_,i)=>day(i));
function simulate(dates,value){
 const logs=[],layers=[],tasks=[];
 const result={
  rename(){return this;},updateMask(mask){assert.equal(mask,true);return this;},
  reduceRegion(){return {evaluate:cb=>cb({total_mm:value})};},clip(){return this;}
 };
 const days={
  filterDate(){return this;},select(){return this;},
  aggregate_array(key){assert.equal(key,'system:time_start');return {evaluate:cb=>cb(dates)};},
  count:()=>({eq:n=>n===dates.length}),sum:()=>result
 };
 const js=W.script('gee','rainfall','6.785952,8.14647,7.70808,9.492634','2026-01-01','2026-12-29');
 vm.runInNewContext(js,{
  ee:{Geometry:{Rectangle:()=>({})},Date:()=>({advance(){}}),ImageCollection:()=>days,Reducer:{mean(){}}},
  Map:{centerObject(){},addLayer:(img,vis,label)=>layers.push(label)},
  Export:{image:{toDrive:args=>tasks.push(args)}},print:(...args)=>logs.push(args)
 });
 return {logs,layers,tasks};
}
test('334 of 363 days produces a partial map, numeric result and labelled export even with interior gaps',()=>{
 const {logs,layers,tasks}=simulate(times.slice(0,334).reverse(),1200);
 assert.equal(logs.find(([k])=>k.startsWith('Missing'))[1].length,29);
 assert.equal(logs.at(-1)[1],1200);
 assert.match(layers[0],/PARTIAL.*334 of 363/);
 assert.match(tasks[0].fileNamePrefix,/PARTIAL_334of363/);
 const gap=simulate(times.filter((_,i)=>i!==31),340);
 assert.equal(gap.logs.find(([k])=>k.startsWith('Missing'))[1][0],'2026-02-01');
});
test('complete dry period preserves zero and empty or ambiguous data never export',()=>{
 const full=simulate(times,0);
 assert.match(full.layers[0],/COMPLETE/);assert.equal(full.logs.at(-1)[1],0);
 for(const run of [simulate([],0),simulate(times,null),simulate([...times,day(0)],1)]){
  assert.equal(run.tasks.length,0);assert.equal(run.layers.length,0);
 }
});
