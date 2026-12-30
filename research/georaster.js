(function(root){
'use strict';
async function library(name,url){
 if(root[name])return root[name];
 await new Promise((resolve,reject)=>{
  const tag=document.createElement('script');tag.src=url;
  tag.onload=resolve;tag.onerror=()=>reject(Error('Cannot load '+name+'. Check your connection and retry.'));
  document.head.append(tag);
 });
 if(!root[name])throw Error(name+' unavailable.');
 return root[name];
}
function projection(epsg,proj4){
 if(epsg===4326)return {forward:p=>p,inverse:p=>p};
 const zone=epsg%100;
 if(epsg===3857)return proj4('EPSG:4326','EPSG:3857');
 if(zone>=1&&zone<=60&&[326,327].includes(Math.floor(epsg/100))){
  return proj4('EPSG:4326','+proj=utm +zone='+zone+(epsg>=32700?' +south':'')+' +datum=WGS84 +units=m +no_defs');
 }
 throw Error('Unsupported or missing CRS. Export as EPSG:4326, EPSG:3857 or WGS84 UTM.');
}
function grid(img){
 const fd=img.getFileDirectory(),keys=img.getGeoKeys()||{};
 const epsg=keys.ProjectedCSTypeGeoKey||keys.GeographicTypeGeoKey;
 const m=fd.ModelTransformation,t=fd.ModelTiepoint,p=fd.ModelPixelScale;
 let left,top,dx,dy;
 if(m){
  if(m[1]||m[4])throw Error('Rotated GeoTIFF. Export a north-up raster first.');
  left=m[3];top=m[7];dx=m[0];dy=-m[5];
 }else if(t&&p){
  dx=p[0];dy=p[1];left=t[3]-t[0]*dx;top=t[4]+t[1]*dy;
 }
 if(![left,top,dx,dy].every(Number.isFinite)||dx<=0||dy<=0)throw Error('Missing or unsupported GeoTIFF transform. Export a north-up georeferenced image.');
 if(keys.GTRasterTypeGeoKey===2){left-=dx/2;top+=dy/2;}
 return {epsg,left,top,right:left+dx*img.getWidth(),bottom:top-dy*img.getHeight()};
}
function extent(g,crs){
 const {left,top,right,bottom}=g;
 let w=Infinity,s=Infinity,e=-Infinity,n=-Infinity;
 for(let i=0;i<=64;i++){
  const x=left+(right-left)*i/64,y=bottom+(top-bottom)*i/64;
  for(const point of [[x,bottom],[x,top],[left,y],[right,y]]){
   const [lon,lat]=crs.inverse(point);
   w=Math.min(w,lon);s=Math.min(s,lat);e=Math.max(e,lon);n=Math.max(n,lat);
  }
 }
 return [w,s,e,n];
}
function render(data,g,crs,bounds,nodata,palette,alpha,rgba){
 const {width,height}=data,[w,s,e,n]=bounds;
 const bands=alpha?data.slice(0,-1):data;
 const valid=i=>(!alpha||data.at(-1)[i]>0)&&bands.every(b=>Number.isFinite(b[i]))&&
  !(nodata!=null&&bands.every(b=>b[i]===nodata));
 let min=Infinity,max=-Infinity;
 for(let i=0;i<width*height;i++)if(valid(i)){
  for(const band of bands){min=Math.min(min,band[i]);max=Math.max(max,band[i]);}
 }
 if(!Number.isFinite(min))throw Error('The preview contains no valid raster cells.');
 const stretch=v=>max===min?128:Math.round(255*(v-min)/(max-min));
 const rgb8=bands.length===3&&bands[0].BYTES_PER_ELEMENT===1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const [u,v]=crs.forward([w+(e-w)*(x+.5)/width,n-(n-s)*(y+.5)/height]);
  const col=Math.floor((u-g.left)*width/(g.right-g.left)),row=Math.floor((g.top-v)*height/(g.top-g.bottom));
  if(!(col>=0&&row>=0&&col<width&&row<height))continue;
  const i=row*width+col,j=4*(y*width+x);
  if(!valid(i))continue;
  for(let c=0;c<3;c++){
   const value=bands[c]===undefined?bands[0][i]:bands[c][i];
   rgba[j+c]=palette?palette[c*palette.length/3+value]/257:rgb8?value:stretch(value);
  }
  rgba[j+3]=255;
 }
 return palette?'Indexed colours':bands.length===3?'RGB · bands 1–3':'Band 1 · greyscale '+min.toPrecision(5)+' to '+max.toPrecision(5);
}
async function read(file){
 if(file.size>64*1024*1024)throw Error('GeoTIFF exceeds 64 MB. Clip it first.');
 const lib=await library('GeoTIFF','https://cdn.jsdelivr.net/npm/geotiff@2.1.3/dist-browser/geotiff.js');
 const tif=await lib.fromBlob(file),img=await tif.getImage(),g=grid(img);
 const crs=projection(g.epsg,g.epsg===4326?null:await library('proj4','https://cdn.jsdelivr.net/npm/proj4@2.12.1/dist/proj4.js'));
 const bounds=extent(g,crs);
 if(!root.GKMap.validBounds(bounds))throw Error('GeoTIFF is outside the supported map extent.');
 const w=img.getWidth(),h=img.getHeight(),fd=img.getFileDirectory(),count=img.getSamplesPerPixel();
 if(w*h>20000000||w*h*Array.from(fd.BitsPerSample||[8]).reduce((sum,b)=>sum+b/8,0)>128*1024*1024)throw Error('Clip the GeoTIFF to 20 megapixels and 128 MB decoded or less.');
 if(![1,2,3].includes(fd.PhotometricInterpretation))throw Error('Convert to greyscale, indexed colour or RGB GeoTIFF first.');
 const samples=count>=3?[0,1,2]:[0];
 const alpha=count===samples.length+1&&[1,2].includes(fd.ExtraSamples?.[0]??fd.ExtraSamples);
 if(alpha)samples.push(count-1);
 const factor=Math.min(1,1400/Math.max(w,h)),width=Math.max(1,Math.round(w*factor)),height=Math.max(1,Math.round(h*factor));
 const data=await img.readRasters({samples,width,height,resampleMethod:'nearest'});
 const image=document.createElement('canvas');image.width=width;image.height=height;
 const ctx=image.getContext('2d'),pixels=ctx.createImageData(width,height);
 const style=render(data,g,crs,bounds,img.getGDALNoData(),fd.ColorMap,alpha,pixels.data);
 ctx.putImageData(pixels,0,0);
 return {image,bounds,info:'EPSG:'+g.epsg+' · '+style};
}
if(typeof module==='object')module.exports={grid,extent,projection,render,read};else root.GKRaster={read,projection,library,grid};
})(globalThis);
