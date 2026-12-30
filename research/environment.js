(function(root){
'use strict';
const A=typeof module==='object'?require('./aoi.js'):root.GKAoi;
const methods={
 rainfall:'Daily NASA POWER rainfall at the centre of your rectangle. For area averages use the CHIRPS script within 50° of the equator.',
 vegetation:'Find Sentinel-2 images. Run the script for median NDVI across clear observations from March 2017 onwards.',
 flood:'Screen for new water against the preceding 60 days. Choose a short event window or up to six intervals across a year. Tile downloads can use about 120 MB.',
 'land-cover':'Find reference images. The script maps the most frequent Dynamic World class from mid-2015 onwards and reports area by class.'
};
function rainRows(json,start,end){
 const values=json?.properties?.parameter?.PRECTOTCORR,rows=[];
 for(let time=Date.parse(start);time<=Date.parse(end);time+=86400000){
  const day=new Date(time).toISOString().slice(0,10);
  const n=values?.[day.replaceAll('-','')];
  if(Number.isFinite(n)&&n>=0)rows.push([day,n]);
 }
 if(!rows.length)throw Error('No rainfall values for this period. Try earlier dates.');
 return rows;
}
function workflow(kind,bbox,start,end){
 const box=A.parse(String(bbox));
 A.dates('range','',start,end);
 if(!Object.hasOwn(methods,kind))throw Error('Choose a valid indicator.');
 if(kind==='rainfall'&&(box[1]<-50||box[3]>50||start<'1981-01-01'))throw Error('Use CHIRPS from 1981 between 50° S and 50° N.');
 const scale={rainfall:5566,vegetation:10,flood:20,'land-cover':10}[kind];
 const code=`// GeoKloud Consulting · ${kind==='rainfall'?'CHIRPS daily rainfall accumulation. Partial totals exclude missing dates.':methods[kind]}
// Check coverage and masks before interpreting or exporting.
var area=ee.Geometry.Rectangle(${JSON.stringify(box)},null,false);
var start=ee.Date('${start}'), end=ee.Date('${end}').advance(1,'day');
Map.centerObject(area);
var scale=${scale};
${kind==='rainfall'?'':`function report(image,reducer){
 print(image.reduceRegion({reducer:reducer,geometry:area,scale:scale,maxPixels:1e10,tileScale:4}));
}`}
`;
 if(kind==='rainfall')return code+`var days=ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
  .filterDate(start,end).select('precipitation');
var requestedStart='${start}', requestedEnd='${end}';
print('Requested dates (inclusive)',requestedStart,requestedEnd);
days.aggregate_array('system:time_start').evaluate(function(times,error){
  if(error || !times){print('Cannot check CHIRPS coverage',error);return;}
  var observed={}, available=[], missing=[];
  function iso(ms){return new Date(ms).toISOString().slice(0,10);}
  times.forEach(function(ms){observed[iso(ms)]=true;});
  for(var t=Date.parse(requestedStart);t<=Date.parse(requestedEnd);t+=86400000){
    var date=iso(t);
    if(observed[date])available.push(date);
    else missing.push(date);
  }
  var found=available.length, required=found+missing.length;
  print('Days found / required',found,required);
  if(missing.length)print('Missing dates (excluded, never treated as zero)',missing);
  if(!found){print('No CHIRPS data. Select an earlier period.');return;}
  if(found!==times.length){print('Unexpected duplicate or invalid dates. Check the collection before summing.');return;}
  var label=missing.length?'PARTIAL':'COMPLETE';
  var coverage=label+' · '+found+' of '+required+' days';
  print('First and last available dates',available[0],available[found-1]);
  print(coverage);
  // Compare only cells with valid rainfall on every available date.
  var result=days.sum().rename('total_mm').updateMask(days.count().eq(found));
  result.reduceRegion({reducer:ee.Reducer.mean(),geometry:area,scale:scale,
    maxPixels:1e10,tileScale:4}).evaluate(function(stats,err){
    if(err){print('Rainfall calculation failed',err);return;}
    if(!stats || stats.total_mm==null){
      print('No pixels cover all available dates here. Try a larger area or a shorter period.');
      return;
    }
    print('Area mean accumulated rainfall (mm) · '+coverage,stats.total_mm);
    var vis={min:0,max:Math.max(25,found*6),palette:['ffffff','5caed1','102a6e']};
    Map.addLayer(result.clip(area),vis,'Rainfall (mm) · '+coverage);
    var name='GeoKloud_CHIRPS_'+label+'_'+found+'of'+required+'_'+requestedStart+'_'+requestedEnd;
    Export.image.toDrive({image:result.clip(area),description:name,fileNamePrefix:name,
      region:area,scale:scale,maxPixels:1e10});
  });
});
`;
 const s2=`var source=ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED').filterBounds(area);
function clear(image){
 var c=image.select('SCL');
 return image.updateMask(c.gte(4).and(c.lte(6)));
}
var scenes=source.filterDate(start,end).map(clear);
print('Scene count',scenes.size());
`;
 const body={
 vegetation:s2+`var result=scenes.map(function(image){return image.normalizedDifference(['B8','B4']);}).median().rename('median_NDVI');
var vis={min:-0.2,max:0.85,palette:['305dad','fff3cb','14733d']};
print('Area mean of median NDVI');
report(result,ee.Reducer.mean());`,
 flood:s2+`function water(image){return image.select('SCL').eq(6);}
var before=source.filterDate(start.advance(-60,'day'),start).map(clear).map(water);
print('Baseline scenes',before.size());
var result=scenes.map(water).max().and(before.mean().lt(0.1)).updateMask(before.count().gte(2)).rename('candidate_water');
var vis={min:0,max:1,palette:['ececec','1465cd']};
print('Candidate new surface water in km². Validate before attributing to flood.');
report(result.multiply(ee.Image.pixelArea()).divide(1e6),ee.Reducer.sum());`,
 'land-cover':`var cover=ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1').filterBounds(area).filterDate(start,end).select('label');
print('Scene count',cover.size());
var result=cover.mode();
var vis={min:0,max:8,palette:['419bdf','397d49','88b053','7a87c6','e49635','dfc35a','c4281b','a59b8f','b39fe1']};
print('Class IDs 0 to 8: water, trees, grass, flooded vegetation, crops, shrub, built, bare, snow/ice');
print('Mapped km² by class');
report(ee.Image.pixelArea().divide(1e6).addBands(result),ee.Reducer.sum().group({groupField:1,groupName:'class'}));`
 };
 return code+body[kind]+`
Map.addLayer(result.clip(area),vis,'${kind}');
Export.image.toDrive({image:result.clip(area),description:'GeoKloud_${kind.replace('-','_')}',region:area,scale:scale,maxPixels:1e10});
`;
}
if(typeof module==='object'){module.exports={workflow,rainRows};return;}
root.GKEnvironment={workflow};
if(!document.getElementById("analysis"))return;
const $=id=>document.getElementById(id),status=$('analysis-status'),links=$('scene-links');
const today=new Date().toISOString().slice(0,10);
$('year').max=today.slice(0,4);$('year').value=String(+today.slice(0,4)-1);
$('start').value=$('year').value+'-01-01';$('end').value=$('year').value+'-12-31';
$('start').max=$('end').max=today;
let revision=0,active;
function reset(){
 active?.abort();active=null;
 root.GKFloodUI.clear();
 $('stop-analysis').hidden=true;
 $('analyse').textContent=$('indicator').value==='flood'?'Estimate new water':'Explore area';
 revision++;links.replaceChildren();status.textContent='';$('analyse').disabled=false;
 $('year-wrap').hidden=$('mode').value!=='year';
 $('from-wrap').hidden=$('to-wrap').hidden=!$('year-wrap').hidden;
 $('method').textContent=methods[$('indicator').value];
 document.dispatchEvent(new Event('aoi-reset'));
}
for(const id of ['indicator','bbox','mode','year','start','end'])$(id).addEventListener('input',reset);
$('observations').addEventListener('input',()=>{
 active?.abort();active=null;root.GKFloodUI.clear();$('stop-analysis').hidden=true;
 revision++;status.textContent='';links.replaceChildren();$('analyse').disabled=false;
});
reset();
function selection(){
 const bbox=A.parse($('bbox').value);
 const period=A.dates($('mode').value,$('year').value,$('start').value,$('end').value);
 return {kind:$('indicator').value,bbox,...period};
}
function link(parent,text,url){
 const a=document.createElement('a');a.textContent=text;a.href=url;a.target='_blank';a.rel='noopener noreferrer';parent.append(a);
}
$('workflow').onclick=()=>{
 try{
  const {kind,bbox,start,end}=selection();
  const file=workflow(kind,bbox,start,end),a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([file],{type:'text/javascript'}));
  a.download='GeoKloud-'+kind+'-'+start+'-'+end+'.js';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  if(!links.querySelector('.editor')){
   link(links,'Paste the downloaded code in Earth Engine and select Run.','https://code.earthengine.google.com/');
   links.lastChild.className='editor';
  }
 }catch(error){status.textContent=error.message;}
};
$('stop-analysis').onclick=()=>{reset();status.textContent='Analysis cancelled.';};
$('analyse').onclick=async()=>{
 reset();const ticket=revision;
 try{
  const {kind,bbox,start,end}=selection(),[w,s,e,n]=bbox;
  $('analyse').disabled=true;status.textContent='Searching for observations…';
  if(kind==='flood'){
   active=new AbortController();
   $('stop-analysis').hidden=false;
   const result=await root.GKFlood.analyse({bbox,start,end},active.signal,text=>{
    if(ticket===revision)status.textContent=text;
   });
   if(ticket===revision)root.GKFloodUI.show(result);
  }else if(kind==='rainfall'){
   const lat=(s+n)/2,lon=(w+e)/2,url=root.GKSuite.rainfall(lat,lon,start,end);
   const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
   if(!response.ok)throw Error('NASA POWER is unavailable. Try again later.');
   const rows=rainRows(await response.json(),start,end);
   if(ticket!==revision)return;
   const days=(Date.parse(end)-Date.parse(start))/86400000+1;
   $('observations').value=rows.map(r=>r.join(',')).join('\n');
   $('indicators').requestSubmit();
   status.textContent='NASA POWER · centre point '+lat.toFixed(5)+', '+lon.toFixed(5)+' · '+rows.reduce((sum,r)=>sum+r[1],0).toFixed(2)+' mm over '+rows.length+' of '+days+' days.'+(rows.length<days?' Missing days excluded.':'');
   link(links,'Open source data',url);
  }else{
   const {scenes}=await root.GKResearch.searchImagery({collection:'sentinel-2-l2a',bbox:bbox.join(','),start,end,cloud:40});
   if(ticket!==revision)return;
   status.textContent=scenes.length?scenes.length+' Sentinel-2 scenes returned · '+start+' to '+end+'. Full images, up to 40% scene cloud. Run the Earth Engine script for indicator values.':'No scenes returned. Try a different area or time period.';
   for(const scene of scenes){
    const panel=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent=String(scene.date).slice(0,10)+' · '+scene.cloud.toFixed(1)+'% cloud · '+scene.id;panel.append(summary);
    link(panel,'Scene metadata',scene.url);
    for(const a of scene.assets)if(a.access==='public')link(panel,a.title+' · '+a.format,a.href);
    links.append(panel);
   }
  }
 }catch(error){if(ticket===revision){active?.abort();status.textContent=error.message;}}
 finally{if(ticket===revision){$('analyse').disabled=false;$('stop-analysis').hidden=true;active=null;}}
};
})(globalThis);
