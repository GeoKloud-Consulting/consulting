(function(root){
'use strict';
const $=id=>document.getElementById(id);
const area=n=>n===null?'Unavailable':n>0&&n<.01?'<0.01 km²':n.toLocaleString('en-GB',{maximumFractionDigits:2})+' km²';
const percent=n=>n>0&&n<.001?'<0.1%':(100*n).toFixed(1)+'%';
function draw(g,mask,bbox){
 const canvas=document.createElement('canvas');
 canvas.width=g.width;canvas.height=g.height;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(g.width,g.height);
 const colours=[[68,78,91,125],[0,0,0,0],[18,79,153,245],[255,97,12,255]];
 // Leaflet stretches image overlays in Web Mercator, not latitude.
 const merc=lat=>Math.asinh(Math.tan(lat*Math.PI/180));
 const top=merc(bbox[3]),bottom=merc(bbox[1]);
 for(let y=0;y<g.height;y++){
  const lat=Math.atan(Math.sinh(top-(top-bottom)*(y+.5)/g.height))*180/Math.PI;
  const row=Math.min(g.height-1,Math.max(0,Math.floor((bbox[3]-lat)*g.height/(bbox[3]-bbox[1]))));
  for(let x=0;x<g.width;x++)pixels.data.set(colours[mask[row*g.width+x]],4*(y*g.width+x));
 }
 ctx.putImageData(pixels,0,0);
 root.GKAoi.showResult?.(canvas.toDataURL(),bbox);
}
function csv(result){
 const {rows,bbox,baselineStart,baselineEnd,g}=result;
 const header='start,end,baseline_start,baseline_end,west,south,east,north,grid_columns,grid_rows,comparable_km2,coverage_percent,candidate_new_water_km2,water_seen_before_km2,scene_ids';
 return [header,...rows.map(r=>[r.start,r.end,baselineStart,baselineEnd,...bbox,g.width,g.height,r.valid.toFixed(5),
  (r.coverage*100).toFixed(3),r.added?.toFixed(5)??'',r.existing?.toFixed(5)??'',
  result.sources.filter(s=>s.stamp<=baselineEnd||r.sources.includes(s)).map(s=>s.id).join('|')].join(','))].join('\n');
}
function show(result){
 const {g,bbox,rows,sources,baselineStart,baselineEnd}=result;
 const valid=rows.filter(r=>r.added!==null);
 const best=valid.reduce((a,b)=>!a||b.added>a.added?b:a,null);
 const selected=best||rows.reduce((a,b)=>a.valid>b.valid?a:b);
 $('flood-result').hidden=false;
 const single=rows.length===1;
 $('analysis-status').textContent=(single?selected.start+' to '+selected.end:valid.length+' of '+rows.length+' intervals comparable')+' · Baseline '+baselineStart+' to '+baselineEnd+'.';
 $('flood-compare').hidden=single;
 $('flood-grid').textContent='Sample grid '+g.width+' × '+g.height+' across '+area(g.total)+'. Each point represents about '+area(g.total/g.points.length)+'.';
 $('flood-warning').textContent=(result.failures?'Some imagery could not be read. ':'')+(result.limited?'The download budget was reached. Try a smaller area or date range.':'');
 const select=$('flood-period');
 select.replaceChildren();
 for(const r of rows)select.add(new Option(r.start+' – '+r.end+' · '+area(r.added)+' · '+percent(r.coverage)+' coverage',String(select.options.length)));
 select.value=String(rows.indexOf(selected));
 select.onchange=()=>{
  const row=rows[Number(select.value)];
  $('flood-value').textContent=area(row.added);
  $('flood-coverage').textContent=percent(row.coverage)+' comparable · '+area(row.valid)+' of '+area(g.total);
  $('flood-existing').textContent=area(row.existing);
  const gap=row.coverage<.8?' Coverage is limited. Narrow the study area or check radar imagery.':'';
  $('flood-interpretation').textContent=row.added===null?
   'Insufficient evidence. At least 25 comparable samples and 20% coverage are required. Try a different interval or check Sentinel-1 radar.':
   (row.added>0?'New water covers '+percent(row.added/row.valid)+' of the comparable area. Check orange areas against radar, river levels and field observations.':
   'No new water was detected at comparable sample points. Short floods, narrow channels or flooding under vegetation may be missed.')+gap;
  $('flood-dates').textContent='Observation dates · '+([...new Set(row.sources.map(s=>s.stamp))].sort().join(', ')||'None usable');
  $('flood-legend').hidden=row.added===null||!root.GKAoi.showResult;
  if(row.added===null)root.GKAoi.showResult?.();
  else draw(g,row.mask,bbox);
 };
 select.onchange();
 $('flood-csv').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv(result)],{type:'text/csv'}));
  a.download='GeoKloud-water-screen-'+rows[0].start+'-'+rows.at(-1).end+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 };
 const details=document.createElement('details'),title=document.createElement('summary');
 title.textContent='Sentinel-2 evidence · '+sources.length+' scenes';details.append(title);
 for(const scene of sources){
  const a=document.createElement('a');
  a.href='https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/'+encodeURIComponent(scene.id);
  a.textContent=scene.stamp+' · '+scene.scale+' m · '+scene.id;a.target='_blank';a.rel='noopener noreferrer';
  details.append(a);
 }
 $('scene-links').append(details);
}
function clear(){
 $('flood-result').hidden=true;$('flood-legend').hidden=true;
 $('flood-csv').onclick=null;$('flood-period').onchange=null;
 root.GKAoi.showResult?.();
}
if(typeof module==='object')module.exports={csv};else root.GKFloodUI={show,clear};
})(globalThis);
