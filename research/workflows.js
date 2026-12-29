(function(root){
'use strict';
const node=typeof module==='object';
const core=node?require('./core.js'):root.GKResearch;
const bands=['B2','B3','B4','B5','B6','B7','B8','B8A','B11','B12'];
const catalogue=Object.create(null);
function ratio(id,group,name,top,bottom,help=''){
 catalogue[id]={group,name,top,bottom,help};
}
function difference(id,group,name,x,y,help){
 ratio(id,group,name,x+' - '+y,x+' + '+y,help);
}
const green='Vegetation & agriculture',blue='Water & moisture',land='Built land & soil',fire='Fire & disturbance';
difference('NDVI',green,'Vegetation greenness','B8','B4');
difference('GNDVI',green,'Green vegetation index','B8','B3');
difference('NDRE',green,'Red-edge vegetation index','B8A','B5');
ratio('EVI',green,'Enhanced vegetation index','2.5 * (B8 - B4)','B8 + 6 * B4 - 7.5 * B2 + 1');
ratio('EVI2',green,'Two-band enhanced vegetation','2.5 * (B8 - B4)','B8 + 2.4 * B4 + 1');
ratio('SAVI',green,'Soil-adjusted vegetation','1.5 * (B8 - B4)','B8 + B4 + 0.5','Uses a soil adjustment factor of 0.5.');
ratio('OSAVI',green,'Optimised soil adjustment','1.16 * (B8 - B4)','B8 + B4 + 0.16');
ratio('VARI',green,'Visible greenness','B3 - B4','B3 + B4 - B2');
ratio('CIgreen',green,'Green chlorophyll index','B8 - B3','B3');
difference('NDWI',blue,'Open water','B3','B8','Water signals alone cannot establish flooding.');
difference('MNDWI',blue,'Water in built environments','B3','B11','Check shadows and bright surfaces.');
difference('NDMI',blue,'Canopy moisture','B8','B11');
ratio('MSI',blue,'Moisture stress','B11','B8','Larger values can indicate greater water stress.');
difference('NDBI',land,'Built-up surface signal','B11','B8','Bare soil can resemble developed land.');
ratio('BSI',land,'Bare soil','(B11 + B4) - (B8 + B2)','(B11 + B4) + (B8 + B2)');
difference('NDTI',land,'Tillage and residue','B11','B12');
difference('NBR',fire,'Burn ratio','B8','B12','Compare with a pre-fire period before assessing damage.');
ratio('BAI',fire,'Burned area index','1.0','(0.1 - B4) * (0.1 - B4) + (0.06 - B8) * (0.06 - B8)','Inspect other dark targets before inferring fire.');
difference('CUSTOM','Custom','Normalised difference','B8','B4');
for(const [id,name,max] of [['slope','Slope in degrees',90],['aspect','Aspect in degrees',360],['hillshade','Shaded relief',255]]){
 catalogue[id]={group:'Terrain',name,max,terrain:true,help:'Static elevation data. Dates do not apply.'};
}
for(const [id,name,help] of [
 ['rainfall','Rainfall accumulation','CHIRPS daily precipitation from 1981, within 50° of the equator. Missing dates are listed in the console and excluded from partial totals.'],
 ['land-cover','Dominant land cover','Dynamic World classes and areas from mid-2015.'],
 ['flood','Candidate new surface water','Compare a short event window with the previous 60 days. Seasonal water can resemble flooding.']
])catalogue[id]={group:'Environmental monitoring',name,help,geeOnly:true};
function describe(id,pair=['B8','B4']){
 const entry=catalogue[id];
 if(!entry)throw Error('Choose a workflow.');
 if(entry.terrain||entry.geeOnly)return entry;
 const info={...entry};
 if(id==='CUSTOM'){
  if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!pair.every(b=>bands.includes(b)))throw Error('Select two different Sentinel-2 bands.');
  info.top=pair.join(' - ');info.bottom=pair.join(' + ');
 }
 info.inputs=[...new Set((info.top+' '+info.bottom).match(/B\d+A?/g))];
 info.scale=info.inputs.some(b=>!['B2','B3','B4','B8'].includes(b))?20:10;
 info.formula='('+info.top+') / ('+info.bottom+')';
 return info;
}
function region(bbox,start,end){
 const q=core.buildImageryQuery({bbox,start,end,cloud:100,collection:'sentinel-2-l2a'});
 return 'var region = ee.Geometry.Rectangle(['+q.bbox.join(', ')+'], null, false);\nMap.centerObject(region);';
}
function earth(id,d,bbox,start,end){
 if(d.geeOnly){
  const env=node?require('./environment.js'):root.GKEnvironment;
  return env.workflow(id,bbox,start,end);
 }
 if(d.terrain){
  const init=region(bbox,'2020-01-01','2020-01-01');
  const [,s,,n]=String(bbox).split(',').map(Number);
  if(s< -56||n>60)throw Error('Choose a region within SRTM coverage (56° S to 60° N).');
  return `// Static SRTM terrain. Derive before clipping to preserve edge neighbours.
${init}
var dem = ee.Image('USGS/SRTMGL1_003').select('elevation');
var result = ee.Terrain.products(dem).select('${id}').clip(region);
Map.addLayer(result, {min:0, max:${d.max}}, '${id}');
Export.image.toDrive({image:result,description:'${id}',region:region,scale:30,maxPixels:1e10});`;
 }
 const init=region(bbox,start,end);
 const after=new Date(Date.parse(end)+86400000).toISOString().slice(0,10);
 const inputs=d.inputs.map(b=>b+": reflectance.select('"+b+"')").join(', ');
 const colour=d.group===blue?'12659e':d.group===green?'006634':'a3401e';
 const high={BAI:200,CIgreen:5,MSI:3}[id]||1;
 return `// ${d.name}. Inspect coverage and adjust the display range as needed.
${init}
var images = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(region).filterDate('${start}', '${after}');
images.size().evaluate(function(count, error) {
  if (error || !count) {print(error || 'No scenes for this period'); return;}
  var series = images.map(function(scene) {
    var scl = scene.select('SCL');
    var clear = scl.gte(4).and(scl.lte(6));
    var reflectance = scene.updateMask(clear).divide(10000);
    var bands = {${inputs}};
    var denominator = reflectance.expression('${d.bottom}', bands);
    return reflectance.expression('${d.formula}', bands)
      .updateMask(denominator.neq(0)).rename('${id}');
  });
  var result = series.median().clip(region);
  Map.addLayer(result, {min:-1,max:${high},palette:['8b5032','ffffff','${colour}']}, '${id}');
  Map.addLayer(series.count().clip(region), {min:0,max:10}, 'Valid observations', false);
  Export.image.toDrive({image:result,description:'${id}_median',region:region,scale:${d.scale},maxPixels:1e10});
});`;
}
function desktop(id,d,qgis){
 const names=d.terrain?['DEM']:d.inputs;
 const load=qgis?`from qgis.core import QgsProject, QgsRasterLayer
project = QgsProject.instance()
def source(name):
    layers = project.mapLayersByName(name)
    if len(layers) != 1 or not isinstance(layers[0], QgsRasterLayer):
        raise ValueError('Load one local raster named ' + name)
    return layers[0].source()
output = Path.home() / '${id}.tif'`:`def source(name):
    return name + '.tif'
output = Path('${id}.tif')`;
 const intro=`# ${d.name} | ${qgis?'QGIS Python editor':'Python'} | single-band local GeoTIFFs
from osgeo import gdal
from pathlib import Path
import numpy as np
gdal.UseExceptions()
${load}
if output.exists():
    raise FileExistsError(output)
names = ${JSON.stringify(names)}
datasets = [gdal.Open(source(name)) for name in names]
first = datasets[0]
if not first.GetProjection() or first.GetGeoTransform(can_return_null=True) is None or any(d.RasterCount != 1 for d in datasets):
    raise ValueError('Use georeferenced single-band rasters')
`;
 const finish=qgis?`\nproject.addMapLayer(QgsRasterLayer(str(output), '${id}'))`:'';
 if(d.terrain)return intro+`# DEM elevations and projected coordinates must both be in metres.
srs = first.GetSpatialRef()
if not srs.IsProjected() or abs(srs.GetLinearUnits() - 1) > 1e-6:
    raise ValueError('Reproject the DEM to a metre-based CRS')
result = gdal.DEMProcessing(str(output), first, '${id}', format='GTiff', computeEdges=True)
result = None`+finish;
 return intro+`# Use aligned, cloud-masked reflectance fractions, not scaled integers.
def grid(d):
    return d.RasterXSize, d.RasterYSize, d.GetGeoTransform(), d.GetProjection()
if any(grid(d) != grid(first) for d in datasets):
    raise ValueError('Align all rasters first')
out = gdal.GetDriverByName('GTiff').Create(str(output), first.RasterXSize, first.RasterYSize, 1, gdal.GDT_Float32, ['COMPRESS=DEFLATE'])
out.SetProjection(first.GetProjection())
out.SetGeoTransform(first.GetGeoTransform())
band = out.GetRasterBand(1)
band.SetNoDataValue(-9999)
for row in range(0, first.RasterYSize, 256):
    window = (0, row, first.RasterXSize, min(256, first.RasterYSize-row))
    ${names.join(', ')} = [d.GetRasterBand(1).ReadAsArray(*window).astype('float32') for d in datasets]
    valid = np.ones(${names[0]}.shape, dtype=bool)
    for d in datasets:
        valid &= d.GetRasterBand(1).GetMaskBand().ReadAsArray(*window) != 0
    numerator = ${d.top}
    denominator = ${d.bottom}
    valid &= np.isfinite(numerator) & np.isfinite(denominator) & (denominator != 0)
    band.WriteArray(np.divide(numerator, denominator, out=np.full_like(denominator,-9999), where=valid), 0, row)
band = out = None`+finish;
}
function script(target,id,bbox,start,end,pair){
 const d=describe(id,pair);
 if(target==='gee')return earth(id,d,bbox,start,end);
 if(!['python','qgis'].includes(target)||d.geeOnly)throw Error('Choose a supported environment.');
 return desktop(id,d,target==='qgis');
}
const api={catalogue,bands,describe,script};
if(node)module.exports=api;else root.GKWorkflows=api;
})(globalThis);
