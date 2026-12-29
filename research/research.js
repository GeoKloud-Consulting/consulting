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
const focus=new URLSearchParams(location.search).get("focus");
if(focus && Array.from($("research-focus").options).some(option=>option.value===focus)) $("research-focus").value=focus;
function planText(p){return [p.title,p.summary,"Candidate evidence and data",...p.sources.map(s=>"- "+s),"Proposed workflow",...p.steps.map((s,i)=>(i+1)+". "+s),"Quality and verification gates",...p.checks.map(s=>"- "+s),"Preliminary guided template, not validated research."].join("\n");}
$("planner-form").addEventListener("submit",e=>{
  e.preventDefault();try{
    plan=core.makePlan(values(e.currentTarget));
    $("plan-title").textContent=plan.title;$("plan-summary").textContent=plan.summary;
    list("plan-sources",plan.sources);list("plan-steps",plan.steps);list("plan-checks",plan.checks);show("plan",true);status("plan","Research brief prepared.");
  }catch(err){plan=null;show("plan",false);status("plan",err.message,true);}
});
$("plan-download").addEventListener("click",()=>{if(plan)save("geokloud-research-brief.txt",planText(plan));});
$("plan-enquiry").addEventListener("click",()=>{
  if(!plan)return;
  const project=(plan.title+"\n"+plan.summary+"\nPlease discuss the proposed research workflow and validation.").slice(0,1600);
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
let imagery;
$("imagery-example").addEventListener("click",()=>{$("collection").value="sentinel-2-l2a";$("bbox").value="7.25, 8.8, 7.65, 9.2";$("start-date").value="2025-01-01";$("end-date").value="2025-02-28";$("cloud").value="30";});
$("imagery-form").addEventListener("submit",async e=>{
  e.preventDefault();const input=values(e.currentTarget);$("imagery-submit").disabled=true;imagery=null;show("imagery",false);status("imagery","Searching Earth Search…");
  try{
    imagery=await core.searchImagery(input);
    $("imagery-title").textContent=imagery.scenes.length?imagery.scenes.length+" candidate scene"+(imagery.scenes.length===1?"":"s"):"No matching scenes returned";
    $("imagery-summary").textContent="Up to ten scenes returned; this is not a complete inventory. Scene-wide cloud cover does not guarantee clear pixels in your study area.";
    $("imagery-scenes").replaceChildren(...imagery.scenes.map(scene=>{
      const el=document.createElement("article");el.className="scene";const a=node("a","Open catalogue record ↗");a.href=scene.url;a.target="_blank";a.rel="noopener noreferrer";el.append(node("strong",scene.id),node("p",scene.date+" · "+scene.cloud+"% scene cloud cover"),a);return el;
    }));
    $("imagery-download").disabled=!imagery.scenes.length;$("imagery-map").disabled=!imagery.scenes.some(s=>s.bbox);show("imagery",true);status("imagery","");
  }catch(err){status("imagery",err.message==="Failed to fetch"?"Could not reach the catalogue; try again later.":err.message,true);}finally{$("imagery-submit").disabled=false;}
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
let draft;
// One-use, same-tab transfer. No project contents travel in the URL or to a server.
try {
  const raw=sessionStorage.getItem(HANDOFF_KEY);
  if(raw){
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

