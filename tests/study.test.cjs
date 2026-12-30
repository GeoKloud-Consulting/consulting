const test=require('node:test');
const assert=require('node:assert/strict');
const study=require('../research/study.js');
const {pack}=require('../research/study-export.js');
const {prepareInput}=require('../research/paper-core.js');
test('offline Nigeria case keeps its reporting window and reproducible calculation',async()=>{
 const r=await study.collect('Recent flooding in Nigeria',async()=>{throw Error()});
 assert.equal(r.refs.length,3);
 assert.equal(r.assets.length,0);
 assert.equal(r.links.length,5);
 assert.equal(prepareInput(study.input(r)).sources.length,3);
 assert.match(study.brief(),/31.9%/);
 assert.equal(study.isCase('Nigeria flood in 2022'),false);
 assert.equal(study.isCase('Flooding in Ghana'),false);
 assert.match(study.audit('Example [R99]',r.refs).join(' '),/IDs: 99/);
 const bytes=pack({...r,mode:'Prepared example'},study.brief(),study);
 assert.equal(Buffer.from(bytes).readUInt32LE(0),0x04034b50);
});
test('literature skips malformed and repeated DOIs, keeping unrelated studies separate',async()=>{
 const item={title:'Test article',abstractText:'Recorded observations in this report support further research. '.repeat(3),doi:'10.1000/test'};
 const r=await study.collect('Malaria in Ghana',async()=>Response.json({resultList:{result:[{},item,item]}}));
 assert.equal(r.refs.length,1);
 assert.equal(r.links.length,0);
 assert.equal(prepareInput(study.input(r)).sources.length,1);
 assert.match(study.audit(item.abstractText,r.refs).join(' '),/uncited/);
});
test('scene links remain associated with dates and band identifiers',async()=>{
 const r=await study.collect('Nigeria flooding',async url=>url.includes('ebi.ac.uk')?Response.json({resultList:{result:[]}}):Response.json({features:[{collection:'sentinel-2-l2a',id:'scene',properties:{datetime:'2026-09-10','eo:cloud_cover':8},assets:{red:{href:'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/33/P/test/red.tif'}}}]}));
 assert.equal(r.assets[0].band,'red');
});
