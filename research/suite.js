(function(root){
'use strict';
const api=typeof module==='object'?require('./core.js'):root.GKResearch;
const datasets=[
 ['Rainfall','CHIRPS v3 precipitation grids','https://data.chc.ucsb.edu/products/CHIRPS/v3.0/','rainfall flood vegetation'],
 ['Land cover','ESA WorldCover 2020 and 2021','https://esa-worldcover.org/en/data-access','land-cover vegetation'],
 ['Surface water','JRC Global Surface Water historical layers','https://global-surface-water.appspot.com/download','flood land-cover'],
 ['Flood impacts','Nigeria flood impact records by year','https://geodiscovery.uwm.edu/catalog/hdx-4cc05f0e-e794-4541-8e99-2073ace1f237','flood'],
 ['Vegetation','Sentinel-2 surface reflectance bands','imagery.html#imagery-form','vegetation land-cover flood'],
 ['Radar','Copernicus Browser · Sentinel-1 GRD','https://browser.dataspace.copernicus.eu/','flood'],
 ['Hydrology','NIHSA river levels and hydrological data requests','https://nihsa.gov.ng/','rainfall flood']
];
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
 if(!rows.length||rows.length>100)throw Error('Provide 1–100 observations.');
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
function script(target,metric,bbox,start,end){
 const bands={NDVI:['B8','B4'],NDWI:['B3','B8']};
 if(!Object.hasOwn(bands,metric))throw Error('Unsupported index.');
 const [a,b]=bands[metric];
 if(target==='gee'){
 const q=api.buildImageryQuery({bbox,start,end,cloud:100,collection:'sentinel-2-l2a'});
 const after=new Date(Date.parse(end)+86400000).toISOString().slice(0,10);
 return `// Earth Engine JavaScript. Inspect valid pixels before exporting.
var region = ee.Geometry.Rectangle([${q.bbox.join(', ')}]);
var images = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region).filterDate('${start}', '${after}');
Map.centerObject(region);
images.size().evaluate(function(count, error) {
  if (error || !count) {print(error || 'No scenes for this period'); return;}
  var index = images.map(function(scene) {
    var scl = scene.select('SCL');
    var clear = scl.eq(4).or(scl.eq(5)).or(scl.eq(6));
    return scene.updateMask(clear).normalizedDifference(['${a}', '${b}']).rename('${metric}');
  }).median().clip(region);
  Map.addLayer(index, {min:-1,max:1,palette:['8b5032','ffffff','${metric==='NDVI'?'006634':'045b94'}']}, '${metric}');
  Export.image.toDrive({image:index,description:'${metric}_median',region:region,scale:10,maxPixels:1e9});
});`;
 }
 if(target==='python')return `# Python with GDAL and NumPy. Use aligned, cloud-masked surface reflectance.
from osgeo import gdal
from pathlib import Path
import numpy as np
gdal.UseExceptions()
a, b = [gdal.Open(name + '.tif') for name in ('${a}', '${b}')]
def grid(d):
    return d.RasterXSize, d.RasterYSize, d.GetGeoTransform(), d.GetProjection()
if grid(a) != grid(b) or not a.GetProjection():
    raise ValueError('Supply aligned georeferenced rasters')
path = '${metric}.tif'
if Path(path).exists():
    raise FileExistsError(path)
out = gdal.GetDriverByName('GTiff').Create(path, a.RasterXSize, a.RasterYSize, 1, gdal.GDT_Float32, ['COMPRESS=DEFLATE'])
out.SetProjection(a.GetProjection())
out.SetGeoTransform(a.GetGeoTransform())
band = out.GetRasterBand(1)
band.SetNoDataValue(-9999)
for row in range(0, a.RasterYSize, 256):
    window = (0, row, a.RasterXSize, min(256, a.RasterYSize-row))
    x,y = [d.GetRasterBand(1).ReadAsArray(*window).astype('float32') for d in (a,b)]
    valid = (x+y != 0) & np.isfinite(x) & np.isfinite(y)
    for d in (a,b):
        valid &= d.GetRasterBand(1).GetMaskBand().ReadAsArray(*window) != 0
    band.WriteArray(np.divide(x-y,x+y,out=np.full_like(x,-9999),where=valid),0,row)
band = out = None`;
 if(target!=='qgis')throw Error('Select a supported environment.');
 return `# Run in the QGIS Python editor with aligned, cloud-masked reflectance layers.
from qgis.analysis import QgsRasterCalculator, QgsRasterCalculatorEntry
from qgis.core import QgsProject, QgsRasterLayer
from pathlib import Path
project = QgsProject.instance()
entries = []
for name in ('${a}', '${b}'):
    layers = project.mapLayersByName(name)
    if len(layers) != 1 or not isinstance(layers[0], QgsRasterLayer):
        raise ValueError('Load one raster named ' + name)
    entry = QgsRasterCalculatorEntry()
    entry.ref, entry.raster, entry.bandNumber = name + '@1', layers[0], 1
    entries.append(entry)
x,y = [e.raster for e in entries]
if not x.crs().isValid() or (x.crs(),x.extent(),x.width(),x.height()) != (y.crs(),y.extent(),y.width(),y.height()):
    raise ValueError('Align both rasters first')
output = Path.home() / '${metric}.tif'
if output.exists():
    raise FileExistsError(output)
formula = '("${a}@1" - "${b}@1") / ("${a}@1" + "${b}@1")'
calc = QgsRasterCalculator(formula,str(output),'GTiff',x.extent(),x.width(),x.height(),entries,project.transformContext())
if int(calc.processCalculation()) != 0:
    raise RuntimeError(calc.lastError())
project.addMapLayer(QgsRasterLayer(str(output),'${metric}'))`;
}
const data={script,series,units,services,datasets,checkCitations,rainfall};
if(typeof module==='object')module.exports=data;else root.GKSuite=data;
})(globalThis);
