(function(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GKResearch = api;
})(globalThis, function() {
  "use strict";
  const templates = {
    "land-cover": ["Land-cover change", ["Landsat or Sentinel-2 surface reflectance; harmonise sensor, season and resolution.", "Study boundary, reference land-cover samples and independent field or high-resolution evidence."], ["Define land-cover classes and baseline/target periods.", "Select comparable scenes, mask cloud and shadow, align imagery and compute features.", "Train or apply a documented classifier; generate class maps and transition statistics.", "Report mapped area, uncertainty and reproducible processing settings."], ["Use independent spatially separated validation samples.", "Check class accuracy, area uncertainty, temporal comparability and data licences."]],
    flood: ["Flood extent and exposure", ["Sentinel-1 SAR pre-event and event scenes; optical imagery where usable.", "Elevation, water occurrence, settlement/infrastructure layers and dated ground observations."], ["Specify the event and exposure definition.", "Apply consistent SAR preprocessing and terrain masking; compare pre-/post-event observations.", "Map candidate inundation and intersect with relevant exposure layers.", "Document uncertain areas and distinguish observed flood extent from future flood risk."], ["Validate with independent observations; check permanent water, shadows and vegetation.", "Do not interpret mapped exposure as confirmed damage or a safety forecast."]],
    buildings: ["Building and infrastructure mapping", ["Licensed high-resolution imagery, existing building footprints and survey reference data.", "Authoritative local boundaries and asset records where accessible."], ["Define target feature and required positional accuracy.", "Select imagery with a resolution suitable for the target.", "Run candidate segmentation or digitisation, remove artefacts and validate geometries.", "Deliver versioned geospatial layers and metadata."], ["Use spatially separated test areas; assess precision, recall and positional error.", "Confirm licence, imagery dates and limitations before operational use."]],
    vegetation: ["Vegetation and agricultural monitoring", ["Sentinel-2 or Landsat surface reflectance, rainfall records and crop calendars.", "Field measurements or independent vegetation reference data."], ["Define season, crop/vegetation target and baseline.", "Mask cloud and shadow; calculate relevant spectral indices and temporal statistics.", "Compare like-for-like seasons and examine climate/land-management confounders.", "Summarise patterns with confidence and reproducible settings."], ["Validate indices against field evidence; account for saturation and mixed pixels.", "Do not equate spectral greenness directly with yields without calibrated evidence."]],
    literature: ["Literature and evidence review", ["Scholarly databases such as OpenAlex, Crossref and discipline-specific indexes.", "Publisher records, primary studies, protocols and relevant grey literature."], ["Define the question, eligibility rules and search terms.", "Record databases, search dates and exact queries; deduplicate and screen records.", "Extract findings, methods, limitations and precise source locations.", "Synthesize evidence, disagreements and gaps; distinguish facts from interpretation."], ["Verify each reference against its source, and each major claim against actual evidence.", "Report selection bias, study quality and review limitations."]],
    proposal: ["Proposal and policy research", ["Official funding notice and eligibility criteria, institutional strategy and local context.", "Relevant baseline data, published research and stakeholder evidence."], ["Read the official call; capture eligibility, objectives, budget rules and deadlines.", "Define problem, objectives, work packages, indicators and implementation responsibilities.", "Develop a proportionate data and evaluation approach; document assumptions.", "Prepare a concept note, risk register and compliance checklist."], ["Verify current call requirements from the official source; do not invent eligibility or funding.", "Have institutional and technical reviewers validate feasibility and evidence."]]
  };
  function makePlan(input) {
    const t = templates[input.focus];
    if (!t || !["question","area","period","deliverable"].every(k=>typeof input[k]==="string" && input[k].trim())) throw Error("Complete the research objective, scope, period and output.");
    return {title:t[0]+" — research brief",summary:"Objective: "+input.question.trim()+"\nScope: "+input.area.trim()+"\nPeriod: "+input.period.trim()+"\nOutput: "+input.deliverable.trim(),sources:t[1],steps:t[2],checks:t[3]};
  }
  function normalizeDoi(value) {
    let d=String(value||"").trim();
    if (/^https?:\/\//i.test(d)) {
      let u; try { u=new URL(d); } catch { throw Error("Enter a valid DOI or DOI URL."); }
      if (!["doi.org","dx.doi.org"].includes(u.hostname.toLowerCase()) || u.username || u.password || u.port || u.search || u.hash) throw Error("Use a DOI or a doi.org URL without query parameters.");
      try { d=decodeURIComponent(u.pathname.slice(1)); } catch { throw Error("The DOI URL is invalid."); }
    } else d=d.replace(/^doi:\s*/i,"");
    if (d.length>300 || !/^10\.\d{4,9}\/[A-Za-z0-9._;()/:+\-=]+$/.test(d) || d.split("/").some(x=>!x||x==="."||x==="..")) throw Error("Enter a valid DOI, for example 10.1038/nature14539.");
    return d.toLowerCase();
  }
  const doiPath=d=>d.split("/").map(encodeURIComponent).join("/");
  async function getJson(url, fetchImpl) {
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const r=await fetchImpl(url,{signal:controller.signal,credentials:"omit",redirect:"error",headers:{Accept:"application/json"}});
      if(r.status===404)return null;
      if(!r.ok)throw Error("Catalogue request failed.");
      return await r.json();
    } finally {clearTimeout(timer);}
  }
  async function lookupDoi(value,fetchImpl=globalThis.fetch) {
    const doi=normalizeDoi(value), path=doiPath(doi);
    let failed=false;
    const registries=[
      ["Crossref","https://api.crossref.org/works/"+path,j=>{
        const m=j.message;
        if(!m || String(m.DOI||"").toLowerCase()!==doi)throw Error("Unexpected record.");
        return {title:m.title?.[0],authors:(m.author||[]).map(a=>({name:[a.given,a.family].filter(Boolean).join(" ")||a.name,family:a.family})),year:m.published?.["date-parts"]?.[0]?.[0]||m.issued?.["date-parts"]?.[0]?.[0],publication:m["container-title"]?.[0],updates:Boolean(m["updated-by"]?.length||m["update-to"]?.length)};
      }],
      ["DataCite","https://api.datacite.org/dois/"+path,j=>{
        const m=j.data?.attributes;
        if(!m || String(m.doi||"").toLowerCase()!==doi)throw Error("Unexpected record.");
        return {title:m.titles?.[0]?.title,authors:(m.creators||[]).map(a=>({name:a.name,family:a.familyName})),year:m.publicationYear,publication:m.publisher,updates:false};
      }]
    ];
    for(const [registry,url,parse] of registries){
      try { const json=await getJson(url,fetchImpl); if(json){const m=parse(json);return {state:"found",doi,registry,url:"https://doi.org/"+path,...m};} } catch {failed=true;}
    }
    return {state:failed?"unavailable":"not_found",doi};
  }
  const comparable=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  function compareMetadata(record,input){
    return [["Title",input.title,record.title],["First author family name",input.author,record.authors?.[0]?.family],["Year",input.year,record.year]].filter(([,wanted])=>String(wanted||"").trim()).map(([field,wanted,actual])=>({field,expected:String(wanted),actual:actual==null||actual===""?null:String(actual),state:actual==null||actual===""?"unavailable":comparable(wanted)===comparable(actual)?"match":"differs"}));
  }
  function date(value){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error("Choose valid start and end dates.");
    const t=Date.parse(value+"T00:00:00Z");
    if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)throw Error("Choose valid dates.");
    return t;
  }
  const collections=["sentinel-2-l2a","landsat-c2-l2"];
  function buildImageryQuery(input){
    if(!collections.includes(input.collection))throw Error("Select a supported collection.");
    const parts=String(input.bbox).split(",").map(x=>x.trim());
    const b=parts.map(Number);
    if(b.length!==4||parts.some(x=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(x))||b.some(x=>!Number.isFinite(x)))throw Error("Enter four decimal coordinates separated by commas.");
    const [w,s,e,n]=b;
    if(w< -180||e>180||s< -90||n>90||w>=e||s>=n||e-w>5||n-s>5)throw Error("Use a valid west/south/east/north bounding box up to 5° wide and high.");
    const a=date(input.start),z=date(input.end);
    if(z<a||z-a>365*86400000)throw Error("Use an ascending date range of at most 366 calendar days.");
    const cloud=Number(input.cloud);
    if(String(input.cloud).trim()===""||!Number.isFinite(cloud)||cloud<0||cloud>100)throw Error("Cloud cover must be between 0 and 100.");
    const u=new URL("https://earth-search.aws.element84.com/v1/search");
    u.search=new URLSearchParams({collections:input.collection,bbox:b.join(","),datetime:input.start+"T00:00:00Z/"+input.end+"T23:59:59Z",limit:"10",query:JSON.stringify({"eo:cloud_cover":{lte:cloud}})}).toString();
    return {url:u.toString(),collection:input.collection,bbox:b,start:input.start,end:input.end,cloud};
  }
  function sceneBounds(feature){
    const b=feature.bbox;
    if(!Array.isArray(b)||![4,6].includes(b.length)||!b.every(Number.isFinite))return null;
    const [w,s,e,n]=b.length===4?b:[b[0],b[1],b[3],b[4]];
    if(w>=e||s>=n||w< -180||e>180||s< -85||n>85||e-w>180)return null;
    return [w,s,e,n];
  }
  async function searchImagery(input,fetchImpl=globalThis.fetch){
    const q=buildImageryQuery(input), j=await getJson(q.url,fetchImpl);
    if(!Array.isArray(j?.features))throw Error("The imagery catalogue did not return a scene list. Try again later.");
    const scenes=j.features.filter(f=>f.collection===q.collection&&typeof f.id==="string"&&f.id.length<=300&&f.id!=="."&&f.id!==".."&&typeof f.properties?.["eo:cloud_cover"]==="number"&&Number.isFinite(f.properties["eo:cloud_cover"])&&f.properties["eo:cloud_cover"]>=0&&f.properties["eo:cloud_cover"]<=q.cloud).slice(0,10).map(f=>({id:f.id,date:f.properties.datetime||"Date unavailable",cloud:f.properties["eo:cloud_cover"],bbox:sceneBounds(f),url:"https://earth-search.aws.element84.com/v1/collections/"+q.collection+"/items/"+encodeURIComponent(f.id)}));
    return {query:q,scenes};
  }
  function words(s){return String(s).normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];}
  // Original browser-only implementation: directional coverage of exact 8-word sequences.
  function compareText(draft,source){
    if(String(draft).length>30000||String(source).length>30000)throw Error("Each text must be at most 30,000 characters.");
    const a=words(draft),b=words(source),k=8;
    if(a.length<k||b.length<k)throw Error("Provide at least eight words in each text.");
    function index(w){const m=new Map();for(let i=0;i<=w.length-k;i++){const key=w.slice(i,i+k).join(" ");if(!m.has(key))m.set(key,[]);m.get(key).push(i);}return m;}
    const ai=index(a),bi=index(b),ad=new Int32Array(a.length+1),bd=new Int32Array(b.length+1),examples=[];
    for(const [key,positions] of ai){const other=bi.get(key);if(!other)continue;
      for(const i of positions){ad[i]++;ad[i+k]--;}for(const i of other){bd[i]++;bd[i+k]--;}
      if(examples.length<10 && !examples.some(x=>x.draftWord+k>positions[0]+1))examples.push({text:key,draftWord:positions[0]+1,sourceWord:other[0]+1});
    }
    const count=d=>{let active=0,total=0;for(let i=0;i<d.length-1;i++){active+=d[i];if(active>0)total++;}return total;};
    const draftMatched=count(ad),sourceMatched=count(bd);
    return {method:"Exact 8-word sequences (case and punctuation normalised)",draftWords:a.length,sourceWords:b.length,draftMatched,sourceMatched,draftCoverage:100*draftMatched/a.length,sourceCoverage:100*sourceMatched/b.length,examples};
  }
  return {makePlan,normalizeDoi,lookupDoi,compareMetadata,buildImageryQuery,searchImagery,compareText};
});

