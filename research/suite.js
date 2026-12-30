(function(root){
'use strict';
const api=typeof module==='object'?require('./core.js'):root.GKResearch;
const datasets=[
 ['Population','WorldPop data portal','https://hub.worldpop.org/','population'],
 ['Transport','OpenStreetMap extracts · Geofabrik','https://download.geofabrik.de/','network'],
 ['Biodiversity','GBIF occurrence records','https://www.gbif.org/occurrence/search','biodiversity'],
 ['Rainfall','CHIRPS v3 precipitation grids','https://data.chc.ucsb.edu/products/CHIRPS/v3.0/','rainfall flood vegetation'],
 ['Land cover','ESA WorldCover 2020 and 2021','https://esa-worldcover.org/en/data-access','land-cover vegetation'],
 ['Surface water','JRC Global Surface Water historical layers','https://global-surface-water.appspot.com/download','flood land-cover'],
 ['Flood impacts','Nigeria flood impact records by year','https://geodiscovery.uwm.edu/catalog/hdx-4cc05f0e-e794-4541-8e99-2073ace1f237','flood'],
 ['Vegetation','Sentinel-2 surface reflectance bands','/research/imagery/#imagery-form','vegetation land-cover flood'],
 ['Radar','Copernicus Browser · Sentinel-1 GRD','https://browser.dataspace.copernicus.eu/','flood'],
 ['Hydrology','NIHSA river levels and hydrological data requests','https://nihsa.gov.ng/','rainfall flood']
];
const mapServices={
 'map-review':['Expert map review','Geospatial intelligence','Map purpose, intended audience, publication requirements and concerns to check'],
 'map-design':['Professional map embellishment','Geospatial intelligence','Current layout, desired styling, page dimensions and final file formats'],
 'map-series':['Complete map series','Geospatial intelligence','Locations or dates, number of sheets, common scale and expected formats'],
 'map-brand':['Institutional map branding','Geospatial intelligence','Institution, brand guidelines, logo placement and intended publication'],
 'map-analysis':['Geospatial analysis support','Geospatial intelligence','Research question, available data, methods tried and desired results'],
};
const services={
 imagery:['Spatial data preparation','Geospatial intelligence','Study boundary, dates, sensors, file format and required resolution'],
 map:['Publication map design','Geospatial intelligence','Number of maps, available layers, intended use, page size and format'],
 integrity:['Reference and citation audit','Research integrity','Document type, approximate reference count and citation style'],
 scripts:['Custom GIS automation','Geospatial intelligence','Current workflow, software version, input files and desired outputs'],
 discovery:['Literature and data review','Scientific research','Research question, study area, years and preferred deliverable'],
 environment:['Environmental monitoring report','Geospatial intelligence','Location, indicators, baseline, reporting period and frequency']
};
function checkCitations(body,refs){
 const ids=s=>Array.from(s.matchAll(/\[(?:R)?([1-9]\d*)\]/gi),m=>m[1]);
 const cited=new Set(ids(body)),listed=refs.split(/\r?\n/).filter(s=>s.trim()).map(l=>ids(l.trim().match(/^\[R?\d+\]/i)?.[0]||'')[0]);
 const unique=new Set(listed.filter(Boolean));
 if(!cited.size||!unique.size)throw Error('Use [1] or [R1] citations and start each reference line with the corresponding ID.');
 const report=(title,values)=>title+': '+(values.join(', ')||'none');
 return [report('Missing references',[...cited].filter(id=>!unique.has(id))),report('Uncited references',[...unique].filter(id=>!cited.has(id))),report('Repeated reference IDs',[...unique].filter(id=>listed.indexOf(id)!==listed.lastIndexOf(id))),report('Unnumbered entries',listed.flatMap((v,i)=>v?[]:[i+1]))].join('\n');
}
const units={flood:'km² inundated',rainfall:'mm rainfall',vegetation:'mean NDVI','land-cover':'% of study area'};
function series(text,kind){
 if(!Object.hasOwn(units,kind))throw Error('Select an indicator.');
 const rows=text.trim().split(/\r?\n/);
 if(/^label,value$/i.test(rows[0]))rows.shift();
 if(!rows.length||rows.length>366)throw Error('Provide 1–366 observations.');
 const seen=new Set();
 const data=rows.map((row,i)=>{
   const [label,v,...rest]=row.split(',').map(s=>s.trim()),n=Number(v);
   if(!label||label.length>65||seen.has(label)||rest.length||!v||!Number.isFinite(n)||n<(kind==='vegetation'?-1:0)||n>(kind==='vegetation'?1:kind==='land-cover'?100:1e9))throw Error('Check the label, duplicate names and range on observation '+(i+1)+'.');
   seen.add(label);return [label,n];
 });
 if(kind==='land-cover'&&data.reduce((a,b)=>a+b[1],0)>100.001)throw Error('Land-cover shares cannot exceed 100% together.');
 return data;
}
function rainfall(lat,lon,start,end){
 if(!String(lat).trim()||!String(lon).trim()||!(Math.abs(Number(lat))<=90&&Math.abs(Number(lon))<=180))throw Error('Enter valid latitude and longitude.');
 api.buildImageryQuery({bbox:'0,0,1,1',collection:'sentinel-2-l2a',cloud:100,start,end});
 if(end>new Date().toISOString().slice(0,10)||start<'1981-01-01')throw Error('Choose dates from 1981 through today.');
 return 'https://power.larc.nasa.gov/api/temporal/daily/point?'+new URLSearchParams({parameters:'PRECTOTCORR',community:'AG',longitude:Number(lon),latitude:Number(lat),start:start.replaceAll('-',''),end:end.replaceAll('-',''),format:'JSON'});
}
function script(...args){
 const workflows=typeof module==='object'?require('./workflows.js'):root.GKWorkflows;
 return workflows.script(...args);
}
const data={script,series,units,services,mapServices,datasets,checkCitations,rainfall};
if(typeof module==='object')module.exports=data;else root.GKSuite=data;
})(globalThis);
