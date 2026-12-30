(function(root,factory){
  const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.GKMap=api;
})(globalThis,function(){
  "use strict";
  const MAX_FEATURES=500,MAX_POSITIONS=30000;
  const supported=["Point","MultiPoint","LineString","MultiLineString","Polygon","MultiPolygon"];
  function validBounds(b){
    return Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=-180&&b[2]<=180&&b[1]>=-85&&b[3]<=85&&b[0]<b[2]&&b[1]<b[3]&&b[2]-b[0]<=180;
  }
  function parseBounds(s){
    const parts=String(s).split(",").map(p=>p.trim());
    if(parts.some(p=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(p)))throw Error("Enter four decimal coordinates: west, south, east, north.");
    const b=parts.map(Number);if(!validBounds(b))throw Error("Use increasing WGS84 bounds, within ±85° latitude and at most 180° longitude; dateline crossing is not supported.");return b;
  }
  function normalizeGeoJSON(raw,studio=false){
    const maxPositions=studio?300000:MAX_POSITIONS;
    if(!raw||typeof raw!=="object"||raw.crs)throw Error("Use WGS84 longitude/latitude GeoJSON without a custom CRS.");
    const input=raw.type==="FeatureCollection"?raw.features:raw.type==="Feature"?[raw]:[{type:"Feature",geometry:raw,properties:{}}];
    const limit=studio?10000:MAX_FEATURES;
    if(!Array.isArray(input))throw Error("Invalid feature collection. Export the layer again with a features array.");
    if(!input.length)throw Error("This layer is empty. Check your selection or export a layer containing features.");
    if(input.length>limit)throw Error("This layer contains "+input.length.toLocaleString("en-US")+" features. Split it into layers of at most "+limit.toLocaleString("en-US")+" features each.");
    let count=0,bounds=[Infinity,Infinity,-Infinity,-Infinity];
    function position(p){
      if(!Array.isArray(p)||p.length<2||typeof p[0]!=="number"||typeof p[1]!=="number"||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>85)throw Error("Coordinates must be WGS84 longitude/latitude within ±85° latitude.");
      if(++count>maxPositions)throw Error("Simplify the dataset to "+maxPositions.toLocaleString("en-US")+" coordinates or fewer.");
      const [x,y]=p;bounds=[Math.min(bounds[0],x),Math.min(bounds[1],y),Math.max(bounds[2],x),Math.max(bounds[3],y)];return [x,y];
    }
    function seq(v,min,fn){
      if(!Array.isArray(v)||v.length<min||v.length>maxPositions)throw Error("The GeoJSON contains an invalid or excessively large geometry.");
      return v.map(fn);
    }
    const line=v=>seq(v,2,position);
    const ring=v=>{const a=seq(v,4,position);if(a[0][0]!==a.at(-1)[0]||a[0][1]!==a.at(-1)[1])throw Error("Polygon rings must be closed.");return a;};
    const polygon=v=>seq(v,1,ring);
    const methods={Point:position,MultiPoint:v=>seq(v,1,position),LineString:line,MultiLineString:v=>seq(v,1,line),Polygon:polygon,MultiPolygon:v=>seq(v,1,polygon)};
    const features=input.map(f=>{
      if(f?.type!=="Feature"||!f.geometry||!supported.includes(f.geometry.type))throw Error("Only point, line and polygon GeoJSON features (including multi-geometries) are supported.");
      const geometry={type:f.geometry.type,coordinates:methods[f.geometry.type](f.geometry.coordinates)};
      const properties=Object.create(null);
      if(f.properties&&typeof f.properties==="object"&&!Array.isArray(f.properties)){
        for(const [k,v] of Object.entries(f.properties).slice(0,32)){
          if(k.length>80||["__proto__","constructor","prototype"].includes(k))continue;
          if(typeof v==="string")properties[k]=v.slice(0,100);
          else if(typeof v==="number"&&Number.isFinite(v)||typeof v==="boolean")properties[k]=v;
        }
      }
      return {type:"Feature",geometry,properties};
    });
    if(bounds[2]-bounds[0]>180)throw Error("Dateline-crossing or greater-than-180° extents are not supported.");
    return {type:"FeatureCollection",features,bounds,positions:count};
  }
  function sceneCollection(scenes){
    const features=[];
    for(const s of scenes||[]){
      if(!validBounds(s.bbox))continue;
      const [w,b,e,n]=s.bbox;
      features.push({type:"Feature",properties:{Scene:String(s.id||"Scene"),Date:String(s.date||"").slice(0,10),...(Number.isFinite(s.cloud)?{"Cloud cover (%)":s.cloud}:{})},geometry:{type:"Polygon",coordinates:[[[w,b],[e,b],[e,n],[w,n],[w,b]]]}});
    }
    if(!features.length)throw Error("No supported scene bounding boxes were returned.");
    return {type:"FeatureCollection",features};
  }
  function unionBounds(a,b){
    if(!a&&!b)throw Error("Add a GeoJSON layer or a raster first.");
    const x=a&&b?[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]:[...(a||b)];
    if(x[2]-x[0]>180)throw Error("The two layers have incompatible or overly wide extents.");
    return x;
  }
  function transform(bounds,view){
    const [w,s,e,n]=bounds,cx=(w+e)/2,cy=(s+n)/2,cos=Math.cos(cy*Math.PI/180),lonKm=111.195*cos,latKm=111.195;
    const width=Math.max((e-w)*lonKm,.1),height=Math.max((n-s)*latKm,.1),factor=Math.min(view.width/(width*1.18),view.height/(height*1.18));
    const project=p=>[view.x+view.width/2+(p[0]-cx)*lonKm*factor,view.y+view.height/2-(p[1]-cy)*latKm*factor];
    return {project,factor,cx,cy,lonKm,latKm};
  }
  const palette=["#1b5689","#d07b33","#26875d","#6f4e98","#b54449","#008da2","#b88621","#536b80"];
  function categoryList(layer,key,base){
    if(!layer||!key)return [{label:"Vector layer",color:base}];
    const keys=[...new Set(layer.features.map(f=>String(Object.hasOwn(f.properties,key)?f.properties[key]:"(missing)")))];
    if(keys.length>8)throw Error("Choose an attribute with at most eight unique values.");
    return keys.map((label,i)=>({label,color:palette[i]}));
  }
  function fields(layer){
    if(!layer)return [];
    return [...new Set(layer.features.flatMap(f=>Object.keys(f.properties)))].filter(key=>new Set(layer.features.map(f=>String(Object.hasOwn(f.properties,key)?f.properties[key]:"(missing)"))).size<=8).sort();
  }
  function scaleBar(factor,target=190){
    const max=target/factor;
    if(!Number.isFinite(max)||max<=0)throw Error("Invalid scale.");
    const unit=10**Math.floor(Math.log10(max)),n=[5,2,1].find(x=>x*unit<=max)||.5;
    const km=n*unit;
    return {km,pixels:km*factor,label:km<1?Number((km*1000).toPrecision(3))+" m":Number(km.toPrecision(3))+" km"};
  }
  function rasterLegend(s){
    const lines=String(s||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(lines.length>8)throw Error("Add at most eight raster legend classes.");
    return lines.map(line=>{const m=line.match(/^(#[0-9a-fA-F]{6})\s*\|\s*(.{1,60})$/);if(!m)throw Error("Raster legend: use one line per class, e.g. #26875d | Vegetation.");return {color:m[1],label:m[2]};});
  }
  return {validBounds,parseBounds,normalizeGeoJSON,sceneCollection,unionBounds,transform,categoryList,fields,scaleBar,rasterLegend};
});
