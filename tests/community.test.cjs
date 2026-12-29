const test=require('node:test'),assert=require('node:assert/strict');
const {filter,key,totals,category}=require('../opportunities/community.js');
const publish=require('../opportunities/tracker.js');
const listings=require('../opportunities/listings.json'),impact=require('../impact/records.json');
const headers='Title|Organisation|Category|Country|Location|Description|Eligibility|Funding details|Requirements|Required documents|Application deadline|Official application URL|Original source URL|Date discovered|Link check|Evidence URL|Evidence excerpt|Missing fields|Status|Change note|Last verified'.split('|');
const today='2026-12-29';
const row=['Title','Org','Job','Nigeria','Home Based','Summary','INTERNAL','','','','2026-12-30','https://example.org/apply','','2026-12-29','ok','','INTERNAL','','Published','INTERNAL','2026-12-29'];
const base={query:'',saved:false,remote:false};
test('publication gate excludes drafts, stale rows, duplicates and private fields',()=>{
 const skip=[[18,'Draft'],[18,'Expired'],[10,'2026-12-28'],[10,'unknown date'],[14,'blocked'],[14,'broken'],[11,'javascript:alert(1)'],[11,'https://example.org/?token=abc']].map(([i,v])=>row.with(i,v));
 const items=publish([headers,row,...skip,row],today);
 assert.equal(items.length,1);assert.ok(!JSON.stringify(items).includes('INTERNAL'));
 assert.throws(()=>publish([headers.with(5,'Unexpected'),row],today));
});
test('saved filters, remote search, rolling dates and deadline boundaries',()=>{
 const a=publish([headers,row],today)[0];
 const b={...a,url:'https://other.example/',deadline:'',rolling:true};
 const c={...a,deadline:'2027-01-05',url:'https://third.example/'};
 assert.deepEqual(filter([a,b,c],{...base,window:'7'},today),[a]);
 assert.deepEqual(filter([a,b,c],{...base,window:'rolling'},today),[b]);
 assert.deepEqual(filter([a,b,c],{...base,query:'org nigeria',remote:true,saved:true},today,new Set([key(c)])),[c]);
 assert.deepEqual(filter([a],base,'2026-12-31'),[]);
 assert.equal(category("Master's Scholarship"),'Scholarships');
});
test('snapshot contains unique usable destinations and dated listings',()=>{
 assert.equal(new Set(listings.items.map(key)).size,listings.items.length);
 assert.equal(filter(listings.items,base,listings.day).length,listings.items.length);
});
test('programme totals do not silently substitute the headline total',()=>{
 const all=totals(impact.rows,'');
 assert.equal(all.count,208);assert.equal(all.rows.length,15);
 assert.equal(totals(impact.rows,'Cohort 1').count,21);
 assert.equal(totals(impact.rows,'Cohort 2').count,27);
 assert.equal(totals(impact.rows,'SAE 2026').count,160);
 assert.equal(impact.headline-all.count,5);
});
