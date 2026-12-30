(function(root){
'use strict';
const library=(...args)=>root.GKRaster.library(...args);
async function projection(code){
 return root.GKRaster.projection(+code,+code===4326?null:await library('proj4','https://cdn.jsdelivr.net/npm/proj4@2.12.1/dist/proj4.js'));
}
function convert(data,fn){
 const walk=a=>Array.isArray(a[0])?a.map(walk):fn(a.slice(0,2));
 return {type:'FeatureCollection',features:data.features.map(f=>({...f,geometry:{...f.geometry,coordinates:walk(f.geometry.coordinates)}}))};
}
function area(g){
 const rad=Math.PI/180;
 function ring(a){
  let sum=0;
  for(let i=1;i<a.length;i++)sum+=(a[i][0]-a[i-1][0])*rad*(Math.sin(a[i][1]*rad)+Math.sin(a[i-1][1]*rad));
  return Math.abs(sum)*6371.0088**2/2;
 }
 if(!g.type.includes('Polygon'))return null;
 return (g.type==='Polygon'?[g.coordinates]:g.coordinates).reduce((sum,rings)=>sum+ring(rings[0])-rings.slice(1).reduce((v,r)=>v+ring(r),0),0);
}
// Standard GeoPackage binary header followed by ISO WKB. Discard Z and M.
function geometry(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint16(0)!==0x4750||v.getUint8(2)!==0)throw Error('Invalid GeoPackage geometry.');
 const flags=v.getUint8(3),env=(flags>>1)&7;
 if(flags&16)return null;
 if(env>4||flags&32)throw Error('Extended GeoPackage geometry is unsupported.');
 let pos=8+[0,32,48,48,64][env];
 function read(depth){
  if(depth>1)throw Error('Unsupported nested geometry.');
  const le=v.getUint8(pos++)===1;
  function uint(){const x=v.getUint32(pos,le);pos+=4;return x;}
  const code=uint(),type=code%1000,dim=Math.floor(code/1000);
  const name=['','Point','LineString','Polygon','MultiPoint','MultiLineString','MultiPolygon'][type];
  if(!name||dim>3)throw Error('Use point, line or polygon GeoPackage layers.');
  function point(){const p=[v.getFloat64(pos,le),v.getFloat64(pos+8,le)];pos+=[16,24,24,32][dim];return p;}
  function list(fn){
   const n=uint();if(n>300000||n>v.byteLength-pos)throw Error('Invalid or oversized GeoPackage geometry.');
   const a=[];for(let i=0;i<n;i++)a.push(fn());return a;
  }
  const coords=type===1?point():type===2?list(point):type===3?list(()=>list(point)):list(()=>{
   const child=read(depth+1);if('Multi'+child.type!==name)throw Error('Invalid multipart geometry.');return child.coordinates;
  });
  return {type:name,coordinates:coords};
 }
 return read(0);
}
async function packageLayers(file,slots){
 if(file.size>64*1024*1024)throw Error('Use a GeoPackage under 64 MB.');
 const init=await library('initSqlJs','https://cdn.jsdelivr.net/npm/sql.js@1.11.0/dist/sql-asm.js');
 const SQL=await init(),db=new SQL.Database(new Uint8Array(await file.arrayBuffer()));
 try{
  db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
  const tables=db.exec("SELECT g.table_name,g.column_name,s.organization,s.organization_coordsys_id FROM gpkg_geometry_columns g JOIN gpkg_spatial_ref_sys s ON s.srs_id=g.srs_id JOIN sqlite_master m ON m.name=g.table_name AND m.type='table'")[0]?.values||[];
  if(!tables.length||tables.length>slots)throw Error('Choose a GeoPackage with 1–'+slots+' vector tables.');
  const items=[];
  for(const [name,col,org,code] of tables){
   if(String(org).toUpperCase()!=='EPSG')throw Error('GeoPackage needs EPSG metadata.');
   const crs=await projection(code),features=[],q=db.prepare('SELECT * FROM "'+String(name).replaceAll('"','""')+'" LIMIT 10001');
   try{
    while(q.step()){
     const row=q.getAsObject(),bytes=row[col];if(!bytes)continue;
     const g=geometry(bytes);if(!g)continue;
     delete row[col];features.push({type:'Feature',properties:row,geometry:g});
    }
   }finally{q.free();}
   if(db.exec('SELECT count(*) FROM "'+String(name).replaceAll('"','""')+'"')[0].values[0][0]>10000)throw Error(name+' exceeds 10,000 rows. Split it before import.');
   items.push({name,data:convert({features},p=>crs.inverse(p))});
  }
  return items;
 }finally{db.close();}
}
async function clip(features,mask){
 if(!mask.length||mask.some(f=>!f.geometry.type.includes('Polygon')))throw Error('Choose a polygon boundary layer.');
 const t=await library('turf','https://cdn.jsdelivr.net/npm/@turf/turf@7.2.0/turf.min.js');
 const boundary=mask.length===1?mask[0]:t.union(t.featureCollection(mask));
 const out=[];
 for(const item of features){
  t.flattenEach(item,f=>{
   const g=f.geometry,keep=geometry=>out.push({type:'Feature',geometry,properties:item.properties});
   if(g.type==='Polygon'){
    const hit=t.intersect(t.featureCollection([f,boundary]));if(hit)keep(hit.geometry);
   }else if(g.type==='Point'){if(t.booleanPointInPolygon(f,boundary))keep(g);}
   else{
    const split=t.lineSplit(f,boundary).features;
    for(const part of split.length?split:[f]){
     const [a,b]=part.geometry.coordinates;
     if(t.booleanPointInPolygon([(a[0]+b[0])/2,(a[1]+b[1])/2],boundary))keep(part.geometry);
    }
   }
  });
 }
 if(!out.length)throw Error('No features intersect this boundary.');
 return {type:'FeatureCollection',features:out};
}
const api={area,convert,projection,geometry,packageLayers,clip};
if(typeof module==='object')module.exports=api;else root.GKSpatial=api;
})(globalThis);
