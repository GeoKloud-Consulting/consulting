"use strict";
(function(){
  const M=globalThis.GKMap,$=id=>document.getElementById(id),canvas=$("map-canvas"),ctx=canvas.getContext("2d");
  if(!ctx){$("map-status").textContent="Canvas is unavailable in this browser.";return;}
  let vector=null,raster=null,vectorSource="",rasterSource="",sceneBounds=false,lastValid=false,vectorVersion=0,rasterVersion=0;
  const TRANSFER="gkResearch.map.v1",W=1800,H=1200,plot={x:70,y:180,width:1260,height:850};
  function status(message,error=false){$("map-status").textContent=message;$("map-status").classList.toggle("error",error);}
  function value(id){return $(id).value.trim();}
  function setFields(){
    const select=$("map-field"),previous=select.value;select.replaceChildren(new Option("Single colour",""),...M.fields(vector).map(k=>new Option(k,k)));
    if([...select.options].some(o=>o.value===previous))select.value=previous;
  }
  function fit(text,x,y,max,fontSize=30,weight="400",color="#172b43"){
    let size=fontSize;ctx.fillStyle=color;ctx.font=weight+" "+size+"px Arial, sans-serif";
    while(ctx.measureText(text).width>max&&size>16){size--;ctx.font=weight+" "+size+"px Arial, sans-serif";}
    while(ctx.measureText(text).width>max&&text.length>1)text=text.slice(0,-2)+"…";
    ctx.fillText(text,x,y);
  }
  function line(a,b,color,width=2){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
  function clearCanvas(){
    ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);
    ctx.fillStyle="#f3f7fb";ctx.fillRect(plot.x,plot.y,plot.width,plot.height);
    ctx.strokeStyle="#cedce8";ctx.lineWidth=2;ctx.strokeRect(plot.x,plot.y,plot.width,plot.height);
    fit("GEOKLOUD CONSULTING",70,64,1240,22,"700","#1b5689");
    fit(value("map-title")||"Map layout",70,127,1660,56,"700","#071b35");
    fit("Add a local layer to create your map",plot.x+75,plot.y+plot.height/2,plot.width-150,37,"600","#1b5689");
    fit("GeoJSON or a PNG/JPEG with known WGS84 bounds",plot.x+75,plot.y+plot.height/2+52,plot.width-140,26,"400","#506377");
  }
  function niceStep(span){
    const raw=span/5,unit=10**Math.floor(Math.log10(raw));
    return unit*([1,2,5,10].find(v=>v*unit>=raw)||10);
  }
  function grid(t){
    const w=t.cx-plot.width/(2*t.factor*t.lonKm),e=t.cx+plot.width/(2*t.factor*t.lonKm),s=t.cy-plot.height/(2*t.factor*t.latKm),n=t.cy+plot.height/(2*t.factor*t.latKm);
    const dx=niceStep(e-w),dy=niceStep(n-s);
    const coord=(num,axis)=>Math.abs(num).toFixed(Math.min(5,Math.max(1,-Math.floor(Math.log10(axis==="lon"?dx:dy)))))+"°"+(axis==="lon"?(num<0?"W":"E"):(num<0?"S":"N"));
    ctx.save();ctx.beginPath();ctx.rect(plot.x,plot.y,plot.width,plot.height);ctx.clip();ctx.setLineDash([7,9]);
    for(let x=Math.ceil(w/dx)*dx,i=0;x<e&&i<15;x+=dx,i++)if(Math.abs(x)<=180){
      const px=t.project([x,t.cy])[0];line([px,plot.y],[px,plot.y+plot.height],"#8198b188",1.5);fit(coord(x,"lon"),px+5,plot.y+plot.height-12,122,17,"600","#172b43");
    }
    for(let y=Math.ceil(s/dy)*dy,i=0;y<n&&i<15;y+=dy,i++)if(Math.abs(y)<=85){
      const py=t.project([t.cx,y])[1];line([plot.x,py],[plot.x+plot.width,py],"#8198b188",1.5);fit(coord(y,"lat"),plot.x+8,py-7,122,17,"600","#172b43");
    }
    ctx.restore();
  }
  function drawGeometry(g,t,color,opacity,strokeWidth){
    function path(seq,close=false){seq.forEach((p,i)=>{const xy=t.project(p);if(i)ctx.lineTo(...xy);else ctx.moveTo(...xy);});if(close)ctx.closePath();}
    function point(p){const xy=t.project(p);ctx.beginPath();ctx.arc(...xy,Math.max(6,strokeWidth*1.8),0,Math.PI*2);ctx.fillStyle=color;ctx.globalAlpha=1;ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.stroke();}
    function lines(seqs){ctx.strokeStyle=color;ctx.lineWidth=strokeWidth;ctx.globalAlpha=1;for(const seq of seqs){ctx.beginPath();path(seq);ctx.stroke();}}
    function polygon(rings){ctx.beginPath();for(const ring of rings)path(ring,true);ctx.fillStyle=color;ctx.globalAlpha=opacity;ctx.fill("evenodd");ctx.globalAlpha=1;ctx.strokeStyle=color;ctx.lineWidth=strokeWidth;ctx.stroke();}
    switch(g.type){case "Point":point(g.coordinates);break;case "MultiPoint":g.coordinates.forEach(point);break;case "LineString":lines([g.coordinates]);break;case "MultiLineString":lines(g.coordinates);break;case "Polygon":polygon(g.coordinates);break;case "MultiPolygon":g.coordinates.forEach(polygon);break;}
  }
  function draw(){
    lastValid=false;$("map-export").disabled=true;
    if(!vector&&!raster){clearCanvas();$("map-info").textContent="No map data loaded.";return;}
    try{
      const title=value("map-title")||"Map layout",field=value("map-field"),color=value("map-colour"),opacity=Number($("map-opacity").value)/100,stroke=Number($("map-stroke").value);
      const entries=vector?M.categoryList(vector,field,color):[],rasterEntries=raster?M.rasterLegend(value("map-raster-legend")):[];
      if(entries.length+rasterEntries.length>10)throw Error("Keep the combined map legend to ten classes or fewer.");
      if(raster&&!rasterEntries.length)rasterEntries.push({label:"Raster preview",color:"#a9c1d9"});
      const bounds=M.unionBounds(vector?.bounds,raster?.bounds),t=M.transform(bounds,plot);
      ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);
      ctx.fillStyle="#071b35";ctx.fillRect(0,0,W,148);
      fit("GEOKLOUD CONSULTING  /  MAP STUDIO",70,48,1660,22,"700","#79c2ff");
      fit(title,70,116,1660,54,"700","#fff");
      ctx.fillStyle=value("map-background");ctx.fillRect(plot.x,plot.y,plot.width,plot.height);
      ctx.save();ctx.beginPath();ctx.rect(plot.x,plot.y,plot.width,plot.height);ctx.clip();
      if(raster){const [w,s,e,n]=raster.bounds,tl=t.project([w,n]),br=t.project([e,s]);ctx.globalAlpha=Number($("map-raster-opacity").value)/100;ctx.drawImage(raster.image,tl[0],tl[1],br[0]-tl[0],br[1]-tl[1]);ctx.globalAlpha=1;}
      if($("map-grid").checked)grid(t);
      if(vector){
        const colours=new Map(entries.map(e=>[e.label,e.color]));
        for(const f of vector.features){const label=field?String(Object.hasOwn(f.properties,field)?f.properties[field]:"(missing)"):"Vector layer";drawGeometry(f.geometry,t,colours.get(label)||color,opacity,stroke);}
      }
      ctx.restore();ctx.strokeStyle="#8ea3b8";ctx.lineWidth=2;ctx.strokeRect(plot.x,plot.y,plot.width,plot.height);
      const lx=1380;
      fit("LEGEND",lx,218,340,26,"700","#071b35");
      let y=264;
      function legend(items,subheading){if(!items.length)return;fit(subheading,lx,y,340,22,"700","#506377");y+=31;for(const e of items){ctx.fillStyle=e.color;ctx.fillRect(lx,y-19,23,23);ctx.strokeStyle="#8ea3b8";ctx.strokeRect(lx,y-19,23,23);fit(e.label,lx+35,y,300,23,"400","#172b43");y+=38;}y+=15;}
      legend(entries,field|| (sceneBounds?"Scene bounding boxes":"Vector layer"));
      legend(rasterEntries,"Raster");
      const arrowY=820;
      fit("N",lx+21,arrowY,85,28,"700","#071b35");ctx.beginPath();ctx.moveTo(lx+28,arrowY+20);ctx.lineTo(lx+5,arrowY+90);ctx.lineTo(lx+28,arrowY+75);ctx.lineTo(lx+51,arrowY+90);ctx.closePath();ctx.fillStyle="#071b35";ctx.fill();
      const scale=M.scaleBar(t.factor,220),barY=arrowY+141;
      line([lx,barY],[lx+scale.pixels,barY],"#071b35",5);line([lx,barY-9],[lx,barY+9],"#071b35",3);line([lx+scale.pixels,barY-9],[lx+scale.pixels,barY+9],"#071b35",3);
      fit(scale.label+" (approx.)",lx,barY+34,340,22,"600","#172b43");
      fit("Source: "+(value("map-source")||[vectorSource,rasterSource].filter(Boolean).join("; ")),70,1082,1660,25,"600","#172b43");
      const notes=sceneBounds?"Scene bounding boxes from catalogue metadata — not satellite pixels. ":"";
      fit(notes+"Local equirectangular preview (WGS84); scale is approximate at the centre latitude.",70,1122,1660,22,"400","#506377");
      fit("GeoKloud Research & Intelligence Centre",70,1165,1660,20,"600","#1b5689");
      $("map-info").textContent=[vector?vector.features.length+" vector feature(s)":null,raster?"Local raster":null,sceneBounds?"Catalogue bounding boxes":null,"WGS84 · approximate local scale"].filter(Boolean).join(" · ");
      lastValid=true;$("map-export").disabled=false;status("Map layout ready. Review the source, legend and scale before exporting.");
    }catch(err){clearCanvas();status(err.message,true);$("map-info").textContent="Map layout requires a correction.";}
  }
  function loadVector(raw,source,isScenes=false){const loaded=M.normalizeGeoJSON(raw);M.unionBounds(loaded.bounds,raster?.bounds);vector=loaded;vectorSource=source;sceneBounds=isScenes;setFields();$("map-source").value=[source,rasterSource].filter(Boolean).join("; ").slice(0,180);draw();}
  $("map-vector").addEventListener("change",async e=>{
    const version=++vectorVersion,file=e.target.files?.[0];if(!file)return;
    try{
      if(file.size>4*1024*1024)throw Error("GeoJSON must be no larger than 4 MB.");
      const raw=JSON.parse(await file.text());if(version!==vectorVersion)return;
      loadVector(raw,"User-supplied GeoJSON: "+file.name.slice(0,80));
    }catch(err){if(version===vectorVersion)status(err instanceof SyntaxError?"The file is not valid GeoJSON JSON.":err.message+" The previous layer, if any, is unchanged.",true);}
  });
  $("map-raster-load").addEventListener("click",async ()=>{
    const version=++rasterVersion,file=$("map-raster").files?.[0];
    let url;
    try{
      if(!file||!["image/png","image/jpeg"].includes(file.type)||file.size>15*1024*1024)throw Error("Choose a local PNG or JPEG no larger than 15 MB.");
      const bounds=M.parseBounds(value("map-raster-bounds"));
      url=URL.createObjectURL(file);const image=new Image();image.src=url;await image.decode();
      if(version!==rasterVersion)return;
      if(image.naturalWidth*image.naturalHeight>20000000)throw Error("The raster exceeds 20 megapixels. Export a smaller preview.");
      M.unionBounds(vector?.bounds,bounds);
      raster={image,bounds};rasterSource="User-supplied raster: "+file.name.slice(0,80);
      if(!value("map-source")||vectorSource&&value("map-source")===vectorSource)$("map-source").value=[vectorSource,rasterSource].filter(Boolean).join("; ").slice(0,180);
      draw();
    }catch(err){if(version===rasterVersion)status(err.message+" The previous raster, if any, is unchanged.",true);}
    finally{if(url)URL.revokeObjectURL(url);}
  });
  $("map-sample").addEventListener("click",()=>{
    rasterVersion++;vectorVersion++;raster=null;rasterSource="";$("map-raster").value="";$("map-vector").value="";
    $("map-title").value="Illustrative land-use map (sample only)";$("map-source").value="Synthetic demonstration — not observed data";
    loadVector({type:"FeatureCollection",features:[
      {type:"Feature",properties:{Class:"Illustrative vegetation"},geometry:{type:"Polygon",coordinates:[[[7.26,9.02],[7.38,9.02],[7.40,9.10],[7.29,9.12],[7.26,9.02]]]}},
      {type:"Feature",properties:{Class:"Illustrative built-up"},geometry:{type:"Polygon",coordinates:[[[7.40,9.03],[7.51,9.03],[7.53,9.12],[7.45,9.16],[7.40,9.03]]]}},
      {type:"Feature",properties:{Class:"Illustrative water"},geometry:{type:"LineString",coordinates:[[7.25,9.13],[7.35,9.18],[7.43,9.16],[7.53,9.20]]}}
    ]},"Synthetic demonstration — not observed data");
    $("map-field").value="Class";draw();
  });
  $("map-clear").addEventListener("click",()=>{vectorVersion++;rasterVersion++;vector=null;raster=null;vectorSource="";rasterSource="";sceneBounds=false;$("map-vector").value="";$("map-raster").value="";$("map-title").value="Map layout";$("map-source").value="";$("map-raster-legend").value="";setFields();draw();status("Map data cleared.");});
  for(const id of ["map-title","map-source","map-field","map-colour","map-background","map-opacity","map-stroke","map-raster-opacity","map-raster-legend","map-grid"])$(id).addEventListener("input",draw);
  $("map-export").addEventListener("click",()=>{
    if(!lastValid)return;
    const factor=$("map-size")?.value==="2"?2:1;
    if(factor===2){
      canvas.width=W*2;canvas.height=H*2;ctx.scale(2,2);draw();
      if(!lastValid){canvas.width=W;canvas.height=H;draw();return;}
    }
    canvas.toBlob(blob=>{if(!blob){status("Unable to export the layout.",true);return;}const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="geokloud-map.png";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);},"image/png");
    if(factor===2){canvas.width=W;canvas.height=H;draw();}
  });
  clearCanvas();
  try{
    const raw=sessionStorage.getItem(TRANSFER);
    if(raw){sessionStorage.removeItem(TRANSFER);const item=JSON.parse(raw);
      if(item&&typeof item.expires==="number"&&item.expires>=Date.now()&&item.expires<=Date.now()+300000&&Array.isArray(item.scenes)&&item.scenes.length<=10){
        $("map-title").value="Satellite scene bounding boxes";$("map-source").value="Element 84 Earth Search (STAC metadata)";
        loadVector(M.sceneCollection(item.scenes),"Element 84 Earth Search (STAC metadata)",true);
      }
    }
  }catch(err){status("Scene transfer unavailable. Import a local GeoJSON file or return to the imagery finder.",true);}
})();
