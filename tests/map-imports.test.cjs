const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../research/core.js'),M=require('../research/map-core.js'),R=require('../research/georaster.js');
const query={bbox:'7,8,8,9',start:'2025-01-01',end:'2025-01-30',cloud:25};
test('static tiles, radar and aerial records are not lost to cloud filters',async()=>{
 for(const collection of ['sentinel-1-grd','naip','cop-dem-glo-30','cop-dem-glo-90']){
  const fixed=collection.startsWith('cop-');
  const result=await api.searchImagery({...query,collection,start:fixed?'':query.start},async url=>{
   const params=new URL(url).searchParams;
   assert.equal(params.has('datetime'),!fixed);assert.equal(params.has('query'),false);
   return Response.json({features:[{id:'tile',collection,bbox:[7,8,8,9]}]});
  });
  assert.equal(result.scenes.length,1);assert.equal(result.scenes[0].cloud,null);
  assert.ok(!('Cloud cover (%)' in M.sceneCollection(result.scenes).features[0].properties));
 }
});
test('optical collections retain cloud limits and discovered collections require a valid catalogue ID',async()=>{
 for(const collection of ['sentinel-2-c1-l2a','sentinel-2-pre-c1-l2a','sentinel-2-l1c']){
  assert.match(new URL(api.buildImageryQuery({...query,collection}).url).searchParams.get('query'),/cloud_cover/);
 }
 const list=await api.discoverCollections(async()=>Response.json({collections:[{id:'../x'},{id:'naip'},{id:'extra-1'}]}));
 assert.deepEqual(list.map(x=>x.id),['extra-1']);
 assert.equal(api.buildImageryQuery({...query,collection:'extra-1'}).cloud,null);
 assert.throws(()=>api.buildImageryQuery({...query,collection:'../x'}));
 const assets=api.extractSceneAssets({assets:{vv:{href:'s3://sentinel-s1-l1c/path/vv.tiff'},other:{href:'https://example.org/test.tif'}}},'sentinel-1-grd');
 assert.equal(assets.length,1);assert.equal(assets[0].access,'aws');
});
const grid=R.grid({getFileDirectory:()=>({ModelTiepoint:[0,0,0,7,9,0],ModelPixelScale:[.5,.5,0]}),getGeoKeys:()=>({GeographicTypeGeoKey:4326}),getWidth:()=>2,getHeight:()=>2});
const crs=R.projection(4326),bounds=R.extent(grid,crs);
test('GeoTIFF uses native georeferencing, transparent NoData and an unflipped greyscale ramp',()=>{
 assert.deepEqual(bounds,[7,8,8,9]);
 const data=Object.assign([new Float32Array([0,5,10,-9999])],{width:2,height:2});
 const pixels=new Uint8ClampedArray(16);
 R.render(data,grid,crs,bounds,-9999,null,false,pixels);
 assert.deepEqual([...pixels],[0,0,0,255,128,128,128,255,255,255,255,255,0,0,0,0]);
 assert.throws(()=>R.projection(9999));
 assert.throws(()=>R.grid({getFileDirectory:()=>({}),getGeoKeys:()=>({})}));
});
test('RGB preserves channel order and UTM hemispheres select the appropriate projection',()=>{
 const data=Object.assign([1,2,3].map(i=>new Uint8Array(4).fill(i)),{width:2,height:2});
 const pixels=new Uint8ClampedArray(16);
 R.render(data,grid,crs,bounds,null,null,false,pixels);
 assert.deepEqual([...pixels.slice(0,4)],[1,2,3,255]);
 assert.match(R.projection(32732,(a,b)=>b),/zone=32 \+south/);
 assert.doesNotMatch(R.projection(32632,(a,b)=>b),/south/);
});
