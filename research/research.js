"use strict";
const core=globalThis.GKResearch, $=id=>document.getElementById(id);
const values=form=>Object.fromEntries(new FormData(form));
function status(id,message="",error=false){const el=$(id+"-status");el.textContent=message;el.classList.toggle("error",error);}
function show(id,on){$(id+"-empty").hidden=on;$(id+"-result").hidden=!on;}
function node(tag,text){const el=document.createElement(tag);el.textContent=String(text);return el;}
function list(id,items){$(id).replaceChildren(...items.map(x=>node("li",x)));}
function facts(id,items){$(id).replaceChildren(...items.flatMap(([k,v])=>[node("dt",k),node("dd",v??"Unavailable")]));}
function save(filename,content,mime="text/plain"){
  const url=URL.createObjectURL(new Blob([content],{type:mime+";charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const HANDOFF_KEY="gkResearch.enquiry.v1";
if($('planner-form')){
let plan;
const planner=globalThis.GKPlanner;
const focus=new URLSearchParams(location.search).get("focus");
const guide=globalThis.GKMethods;
if(guide){
 guide.attach(document);
 if(Object.hasOwn(guide.areas,focus))$("research-focus").value=guide.areas[focus];
}
else if(focus && Array.from($("research-focus").options).some(option=>option.value===focus)) $("research-focus").value=focus;
function planText(p){
  const lines=[p.title,p.summary];
  function section(title,items,ordered=false){
    if(items?.length)lines.push("",title,...items.map((item,i)=>(ordered?(i+1)+". ":"- ")+item));
  }
  section("Review the suggested design",p.notes);
  section("Candidate data portals · verify coverage, access and licence",p.datasets?.map(d=>d.title+" — "+d.url));
  section("Candidate evidence and data",p.sources);
  section("Proposed workflow",p.steps,true);
  section("Quality and verification gates",p.checks);
  section("Suggested deliverables",p.outputs);
  return lines.concat("Draft only. Confirm the methods and data availability before analysis.").join("\n");
}
function plannerDetails(p){
  for(const [section,id,items] of [["guidance","notes",p.notes],["delivery","outputs",p.outputs]]){
    $("plan-"+section).hidden=!items?.length;
    list("plan-"+id,items||[]);
  }
  $("plan-access").hidden=!p.datasets?.length;
  if(planner)return;
  $("plan-datasets").replaceChildren(...(p.datasets||[]).map(({title,url})=>{
    const item=node("li",""),link=node("a",title+" ↗");
    link.href=url;link.target="_blank";link.rel="noopener noreferrer";
    item.append(link);
    return item;
  }));
}
$("planner-form").addEventListener("input",()=>{planner?.reset();plan=null;show("plan",false);status("plan","");});
$("planner-form").addEventListener("submit",e=>{
  e.preventDefault();try{
    const input=values(e.currentTarget);
    plan=(guide?guide.design:core.makePlan)(input);
    $("plan-title").textContent=plan.title;$("plan-summary").textContent=plan.summary;
    plannerDetails(plan);list("plan-sources",plan.sources);list("plan-steps",plan.steps);list("plan-checks",plan.checks);show("plan",true);status("plan","Research brief prepared.");
    planner?.render(input,plan);
  }catch(err){planner?.reset();plan=null;show("plan",false);status("plan",err.message,true);}
});
$("plan-download").addEventListener("click",()=>{if(plan)save("geokloud-research-brief.txt",planner?planner.text():planText(plan));});
$("plan-enquiry").addEventListener("click",()=>{
  if(!plan)return;
  const project=("Please review this research design and its validation requirements.\n"+plan.title+"\n"+plan.summary+"\n"+(plan.matched||[]).join(", ")).slice(0,1600);
  try {
    sessionStorage.setItem(HANDOFF_KEY,JSON.stringify({project,expires:Date.now()+300000}));
    location.assign("enquiry.html");
  }catch{
    status("plan","This browser blocked the private transfer. Download or copy the brief, then open Discuss a project.",true);
  }
});

}

if($('doi-form')){
let doi;
$("doi-form").addEventListener("submit",async e=>{
  e.preventDefault();const input=values(e.currentTarget);$("doi-submit").disabled=true;doi=null;show("doi",false);status("doi","Checking public registries…");
  try{
    const record=await core.lookupDoi(input.doi);
    if(record.state!=="found"){status("doi",record.state==="not_found"?"No record found in Crossref or DataCite. The DOI may be incorrect or registered elsewhere.":"The registries could not be checked reliably. Try again later; this is not evidence of a fabricated reference.",true);return;}
    const comparisons=core.compareMetadata(record,input);doi={...record,comparisons};
    $("doi-outcome").textContent=comparisons.some(c=>c.state==="differs")?"Metadata found · comparison differs":"Metadata found";
    $("doi-title").textContent=record.title||"Title unavailable";
    facts("doi-facts",[["DOI",record.doi],["Authors",record.authors.map(a=>a.name).filter(Boolean).join("; ")||"Unavailable"],["Year",record.year],["Source",record.publication],["Registry",record.registry]]);
    list("doi-comparisons",comparisons.map(c=>c.field+": "+c.state+(c.state==="differs"?" (record: "+c.actual+")":"")));
    $("doi-notice").hidden=false;$("doi-notice").textContent=(record.updates?"Registry reports an update; review the publisher record. ":"")+"A DOI match does not verify the paper's claims, quality or retraction status.";
    $("doi-resolve").href=record.url;show("doi",true);status("doi","");
  }catch(err){status("doi",err.message,true);}finally{$("doi-submit").disabled=false;}
});
$("doi-download").addEventListener("click",()=>{if(doi)save("geokloud-doi-metadata.json",JSON.stringify(doi,null,2),"application/json");});

}

if($('imagery-form')){
let imagery,revision=0;
function adaptFilters(){
 const info=core.collectionInfo($("collection").value)||{};
 $("collection-note").textContent=info.hint||"";
 $("imagery-cloud").hidden=$("cloud").disabled=!info.cloud;
 $("imagery-dates").hidden=$("start-date").disabled=$("end-date").disabled=!!info.static;
}
$("collection").addEventListener("input",adaptFilters);
adaptFilters();
if(typeof fetch==="function")core.discoverCollections().then(items=>{
 if(!items.length)return;
 const group=document.createElement("optgroup");group.label="More from Earth Search";
 for(const item of items)group.append(new Option(item.title,item.id));
 $("collection").append(group);
}).catch(()=>{/* The built-in collections remain available offline. */});
$("imagery-form").addEventListener("input",()=>{
 revision++;imagery=null;show("imagery",false);status("imagery","");$("imagery-submit").disabled=false;
});
function externalLink(label,url){const a=node("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";return a;}
function formatAssetSize(bytes){return bytes>=1048576?(bytes/1048576).toFixed(1)+" MB":bytes>=1024?(bytes/1024).toFixed(1)+" KB":bytes+" B";}
$("imagery-example").addEventListener("click",()=>{$("collection").value="sentinel-2-l2a";$("bbox").value="7.25, 8.8, 7.65, 9.2";$("start-date").value="2025-01-01";$("end-date").value="2025-02-28";$("cloud").value="30";adaptFilters();});
// Match the two Yola search windows in study.js. Visitors run the search themselves.
const study=new URLSearchParams(location.search).get("study");
if(study==="yola-feb" || study==="yola-sep"){
  const february=study==="yola-feb";
  $("collection").value="sentinel-2-l2a";
  $("bbox").value="12.25, 9.1, 12.65, 9.45";
  $("start-date").value=february?"2026-02-01":"2026-09-01";
  $("end-date").value=february?"2026-02-28":"2026-09-30";
  $("cloud").value="40";
  adaptFilters();
}
$("imagery-form").addEventListener("submit",async e=>{
  e.preventDefault();const ticket=++revision,input=values(e.currentTarget);$("imagery-submit").disabled=true;imagery=null;show("imagery",false);status("imagery","Searching Earth Search…");
  try{
    const result=await core.searchImagery(input);if(ticket!==revision)return;imagery=result;
    $("imagery-title").textContent=imagery.scenes.length?imagery.scenes.length+" candidate scene"+(imagery.scenes.length===1?"":"s"):"No matching scenes returned";
    $("imagery-summary").textContent="Source files cover full scenes or tiles. Check access requirements before downloading."+(imagery.query.cloud==null?"":" Scene cloud estimates may differ from your study area.");
    $("imagery-scenes").replaceChildren(...imagery.scenes.map(scene=>{
      const el=document.createElement("article");el.className="scene imagery-card";
      const record=externalLink("Open catalogue record ↗",scene.url);
      el.append(node("strong",scene.id),node("p",scene.date+(scene.cloud==null?"":" · "+scene.cloud+"% scene cloud cover")),record);
      const assets=Array.isArray(scene.assets)?scene.assets:[];
      const direct=assets.filter(a=>a.access==="public"||a.access==="provider");
      const aws=assets.filter(a=>a.access==="aws");
      const preview=direct.find(a=>a.preview&&a.access==="public")||direct.find(a=>a.preview);
      if(preview){
        const controls=document.createElement("div");controls.className="preview-controls";
        const button=node("button","Load scene preview");button.type="button";button.className="secondary";
        const img=document.createElement("img");img.className="satellite-preview";img.alt="Catalogue preview of "+scene.id;img.hidden=true;img.referrerPolicy="no-referrer";img.decoding="async";
        const message=node("p","");message.className="small";message.setAttribute?.("role","status");
        button.addEventListener("click",()=>{
          button.disabled=true;message.textContent="Loading the provider’s preview…";img.hidden=false;img.src=preview.href;
        });
        img.addEventListener("load",()=>{button.hidden=true;message.textContent="Provider preview · not an AOI clip or analysis.";});
        img.addEventListener("error",()=>{img.hidden=true;button.disabled=false;message.textContent="Preview unavailable. Use the source record or select another scene.";});
        controls.append(button,img,message);el.append(controls);
      }
      if(direct.length){
        const details=document.createElement("details");details.className="asset-details";
        details.append(node("summary","Image files ("+direct.length+")"));
        const list=document.createElement("div");list.className="asset-list";
        for(const asset of direct){
          const row=document.createElement("div");row.className="asset-row";
          const meta=document.createElement("div");
          meta.append(node("b",asset.title),node("small",asset.format+(asset.bytes!==null?" · "+formatAssetSize(asset.bytes):"")+(asset.access==="provider"?" · provider access may be required":"")));
          const link=externalLink(asset.preview?"Open image ↗":"Open / download ↗",asset.href);
          link.className="asset-download";link.setAttribute?.("aria-label","Open or download "+asset.title+" for "+scene.id);
          row.append(meta,link);list.append(row);
        }
        details.append(list,node("p","Files come directly from the data provider. If the browser displays a file, use Save link as. Full scenes and bands may be large."));el.append(details);
      }else{
        const unavailable=node("p","No supported direct HTTPS image files were returned. Try another scene or use the catalogue/provider record.");unavailable.className="asset-unavailable";el.append(unavailable);
      }
      if(aws.length){
        const details=document.createElement("details");details.className="asset-details";
        details.append(node("summary","AWS-access image assets ("+aws.length+")"),node("p","These S3 paths can require AWS credentials and requester-pays charges. GeoKloud does not automatically download them."));
        for(const asset of aws){const row=document.createElement("div");row.className="asset-row";const code=node("code",asset.href);row.append(node("b",asset.title),code);details.append(row);}el.append(details);
      }
      return el;
    }));
    $("imagery-download").disabled=!imagery.scenes.length;$("imagery-map").disabled=!imagery.scenes.some(s=>s.bbox);show("imagery",true);status("imagery","");
  }catch(err){if(ticket===revision)status("imagery",err.message==="Failed to fetch"?"Could not reach the catalogue; try again later.":err.message,true);}finally{if(ticket===revision)$("imagery-submit").disabled=false;}
});
$("imagery-download").addEventListener("click",()=>{if(imagery?.scenes.length)save("geokloud-scene-list.json",JSON.stringify(imagery,null,2),"application/json");});
$("imagery-map").addEventListener("click",()=>{
  if(!imagery?.scenes.some(s=>s.bbox))return;
  try{
    sessionStorage.setItem("gkResearch.map.v1",JSON.stringify({scenes:imagery.scenes.filter(s=>s.bbox).map(({id,date,cloud,bbox})=>({id,date,cloud,bbox})),expires:Date.now()+300000}));
    location.assign("map.html");
  }catch{status("imagery","Private map transfer is unavailable in this browser. Download the scene list.",true);}
});


}

if($('similarity-form')){
let similarity;
$("similarity-form").addEventListener("submit",e=>{
  e.preventDefault();const input=values(e.currentTarget);
  try{
    similarity=core.compareText(input.draft,input.source);
    facts("similarity-facts",[["Draft",similarity.draftCoverage.toFixed(1)+"% ("+similarity.draftMatched+" of "+similarity.draftWords+" words)"],["Reference",similarity.sourceCoverage.toFixed(1)+"% ("+similarity.sourceMatched+" of "+similarity.sourceWords+" words)"]]);
    list("similarity-matches",similarity.examples.length?similarity.examples.map(x=>x.text+" — draft word "+x.draftWord+", reference word "+x.sourceWord):["No exact shared eight-word sequences found."]);
    show("similarity",true);status("similarity","Comparison completed locally.");
  }catch(err){similarity=null;show("similarity",false);status("similarity",err.message,true);}
});
function clearSimilarity(){similarity=null;show("similarity",false);$("similarity-facts").replaceChildren();$("similarity-matches").replaceChildren();status("similarity","");}
$("similarity-form").addEventListener("input",clearSimilarity);
$("similarity-clear").addEventListener("click",()=>{$("similarity-form").reset();clearSimilarity();$("draft-text").focus();});
$("similarity-download").addEventListener("click",()=>{if(similarity)save("geokloud-text-comparison.json",JSON.stringify({...similarity,limitation:"Only the two supplied texts were checked; overlap is not evidence of plagiarism."},null,2),"application/json");});

}

if($('enquiry-form')){
const service=new URLSearchParams(location.search).get("service");
const areas=new Map([
  ["spatial","Geospatial intelligence"],
  ["evidence","Scientific research"],
  ["policy","Proposal and policy intelligence"],
  ["project-delivery","Project delivery"]
]);
if(areas.has(service))$("enquiry-service").value=areas.get(service);
let draft;
// One-use, same-tab transfer. No project contents travel in the URL or to a server.
try {
  const raw=sessionStorage.getItem(HANDOFF_KEY);
  if(raw&&!new URLSearchParams(location.search).has("quote")){
    sessionStorage.removeItem(HANDOFF_KEY);
    const transfer=JSON.parse(raw);
    if(transfer && typeof transfer.project==="string" && typeof transfer.expires==="number" && Date.now()<=transfer.expires && transfer.expires<=Date.now()+300000){
      $("project").value=transfer.project.slice(0,1600);
      status("enquiry","Research brief added. Review it before preparing an email.");
    }
  }
}catch{ /* The visitor can fill the form normally if storage is unavailable. */ }
function resetEnquiry(){draft=null;$("enquiry-draft").hidden=true;$("enquiry-mail").removeAttribute("href");$("enquiry-preview").textContent="";status("enquiry","");}
$("enquiry-form").addEventListener("input",resetEnquiry);
$("enquiry-form").addEventListener("submit",e=>{
  e.preventDefault();const v=values(e.currentTarget);resetEnquiry();
  if(!v.name.trim()||!v.project.trim()){status("enquiry","Enter your name and project summary.",true);return;}
  draft=["Research enquiry","Name: "+v.name.trim(),"Organisation: "+(v.organisation.trim()||"Not specified"),"Email: "+v.email,"Area of interest: "+v.service,"Project summary:",v.project.trim()].join("\n");
  $("enquiry-preview").textContent=draft;$("enquiry-mail").href="mailto:geokloudconsulting@gmail.com?subject="+encodeURIComponent("Research project enquiry")+"&body="+encodeURIComponent(draft);$("enquiry-draft").hidden=false;status("enquiry","Draft ready. Nothing has been sent.");
});
$("enquiry-copy").addEventListener("click",async()=>{if(!draft)return;try{await navigator.clipboard.writeText(draft);status("enquiry","Draft copied.");}catch{status("enquiry","Clipboard unavailable. Select and copy the displayed draft.",true);}});

}
