(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.GKResearch;
const snapshot={asOf:'2026-10-20',affected:673350,displaced:214997,states:28,lgas:134};
const sources=[
 ['Etuk, P. (2026, October 23). Flooding kills 245, displaces over 214,000 Nigerians — NEMA. The Punch.','https://punchng.com/flooding-kills-245-displaces-over-214000-nigerians-nema/','As of 20 October 2026 the national dashboard figures cited by NEMA were 673,350 affected and 214,997 displaced across 134 local government areas in 28 states. This is a secondary account.'],
 ['United Nations Office for the Coordination of Humanitarian Affairs. (2026, August 28). Anticipatory action framework: Nigeria – Floods.','https://www.unocha.org/publications/report/nigeria/anticipatory-action-framework-nigeria-floods-28-august-2026','The framework plans assistance for people facing riverine flooding along the Benue in seven Adamawa LGAs. It is a plan, not a count of people reached.'],
 ['National Emergency Management Agency. (2026). NEMA DG activates National Emergency Operations Centre for 2026 flood response.','https://nema.gov.ng/nema-dg-activates-national-emergency-operations-centre-for-2026-flood-response/','NEMA activated a national centre for coordinating flood information and response during the rainy season.']
].map(([title,url,note])=>({title,url,note,kind:'Curated source note'}));
const portals=[
 ['Sentinel-1 GRD · select matching orbit passes before and during a documented flood near Yola','https://browser.dataspace.copernicus.eu/'],
 ['CHIRPS v3 · rainfall files, compare event totals with the same season in prior years','https://data.chc.ucsb.edu/products/CHIRPS/v3.0/'],
 ['NIHSA · request river gauge observations and check hydrological bulletins','https://nihsa.gov.ng/']
];
const windows=[['2026-02-01','2026-02-28'],['2026-09-01','2026-09-30']].map(([start,end])=>({start,end,bbox:'12.25,9.1,12.65,9.45',cloud:40,collection:'sentinel-2-l2a'}));
function isCase(q){
 return /\bnigeria(n)?\b/i.test(q)&&/\bflood\w*\b/i.test(q)&&!(q.match(/\b(?:19|20)\d\d\b/g)||[]).some(y=>y!=='2026');
}
function brief(){
 const s=snapshot,ratio=(100*s.displaced/s.affected).toFixed(1);
 return `# Flooding and displacement in Nigeria through 20 October 2026

## Abstract
How extensive was displacement relative to the reported impact of flooding in Nigeria? Using a national reporting snapshot, this study finds ${ratio} reported displacements per 100 affected people [R1]. A separate review of plans for the Benue corridor shows why these national figures cannot establish whether a local intervention worked [R2].

## Background
National reporting and local planning answer different questions. NEMA activated a centre to coordinate information during the flood season [R3]. In Adamawa, humanitarian planners targeted specific riverine communities [R2]. Comparing the two requires attention to dates, geographic boundaries and the meaning of each count.

## Methods
We extracted aggregate figures attributed to NEMA in a press report [R1] and divided the reported number displaced by the reported number affected. Both figures use the same reporting cut-off. We treated the UN framework as evidence of planning only [R2]. No satellite pixels or household records were analysed.

## Results
By 20 October, the reported impact spanned ${s.lgas} local government areas across ${s.states} states. The dashboard recorded ${s.affected.toLocaleString('en-US')} people affected and ${s.displaced.toLocaleString('en-US')} displaced [R1]. The ratio was ${ratio}%. Adding the two counts would risk counting the same people twice.

## Discussion
The national ratio gives a sense of the scale of displacement relative to the broader emergency. It cannot establish the probability that an individual household moved. The seven Adamawa local government areas covered by the anticipatory framework form a narrower population [R2]. Evaluating the programme would require local records of assistance, timing and displacement together with comparable information for communities outside its coverage.

## Limitations and next steps
The figures come from a secondary account of a changing dashboard. They do not establish a final annual total or a causal link with rainfall. Before mapping inundation near Yola, establish the flood dates from gauge records, compare matched radar scenes and exclude permanent water. Validate the resulting boundary against independent observations before estimating exposure.

## Conclusion
The reported displacement count was close to one third of the affected count. Local response decisions require disaggregated observations with common reporting dates and clear definitions.`;
}
async function collect(q,fetcher=fetch){
 const flood=isCase(q),refs=flood?[...sources]:[],log=[],assets=[];
 const keywords=flood?'Nigeria AND flood*':q.toLowerCase().match(/[\p{L}\d]{3,}/gu)?.filter(w=>!['write','paper','research','about','recent','the','and','with','please','for','academic','scientific'].includes(w)).slice(0,7).join(' AND ');
 if(!keywords)throw Error('Include a subject and location in your request.');
 const url='https://www.ebi.ac.uk/europepmc/webservices/rest/search?'+new URLSearchParams({query:keywords+' AND HAS_ABSTRACT:Y',format:'json',resultType:'core',pageSize:'8'});
 const timed=u=>fetcher(u,{signal:AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer'});
 const jobs=[timed(url).then(async r=>{
   if(!r.ok)throw Error();
   const items=(await r.json()).resultList.result;
   const seen=new Set();
   for(const item of items){
     let doi;try{doi=core.normalizeDoi(item.doi||'');}catch{continue;}
     if(!doi||seen.has(doi)||!item.title||!item.abstractText||item.isRetracted==='Y')continue;
     const note=item.abstractText.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
     if(note.length<100)continue;
     seen.add(doi);
     refs.push({title:[item.authorString?.slice(0,95),item.pubYear,item.title.slice(0,190)].filter(Boolean).join(' '),url:'https://doi.org/'+encodeURI(doi),note:note.slice(0,1200),kind:'Europe PMC abstract excerpt'});
     if(seen.size===4)break;
   }
   log.push('Europe PMC returned '+seen.size+' usable abstracts. Full texts were not checked.');
 }).catch(()=>log.push('Europe PMC search unavailable. No live literature added.'))];
 if(flood)for(const w of windows)jobs.push(core.searchImagery(w,timed).then(({scenes})=>{
   const rows=scenes.flatMap(s=>s.assets.filter(a=>a.access==='public'&&!a.preview).map(a=>({scene:s.id,date:s.date,cloud:s.cloud,band:a.key,url:a.href})));
   assets.push(...rows);log.push(w.start+' · '+rows.length+' public raster links near Yola. No pixel analysis.');
 }).catch(()=>log.push(w.start+' · imagery catalogue unavailable. Retry using the saved search.')));
 await Promise.all(jobs);
 return {q,refs,log,assets,flood,url,links:flood?[...portals,...windows.map(w=>['Yola · Sentinel-2 catalogue query '+w.start,core.buildImageryQuery(w).url])]:[]};
}
function input(run){
 const clean=s=>s.replace(/[|\r\n]/g,' ');
 return {topic:run.q,objective:run.flood?'Review the requested topic within the limits of the national October snapshot. Distinguish the Adamawa case and prior literature.':'Write a critical review addressing the request using only the supplied excerpts.',methods:'Secondary synthesis of retrieved excerpts and available curated notes. No primary fieldwork or raster analysis.',findings:run.flood?'Reported displacement divided by reported affected count multiplied by 100 = '+(100*snapshot.displaced/snapshot.affected).toFixed(1)+'% [R1], as of 20 October 2026.':'',section:'full',evidence:run.refs.map(r=>clean(r.title+' '+r.url).slice(0,420)+' | '+clean(r.note)).join('\n')};
}
function audit(draft,refs){
 const ids=[...draft.matchAll(/\[R(\d+)\]/g)].map(m=>Number(m[1]));
 const unknown=[...new Set(ids.filter(i=>!refs[i-1]))];
 const lines=['Exact eight-word matches against supplied notes and retrieved excerpts only. No full-text plagiarism or AI detector service ran.','Unrecognised citation IDs: '+(unknown.join(', ')||'none'), 'Missing evidence markers: '+(draft.match(/\[EVIDENCE NEEDED\]/gi)||[]).length];
 refs.forEach((r,i)=>{
   let score='insufficient text';
   try{score=core.compareText(draft,r.note).draftCoverage.toFixed(1)+'% of draft words matched';}catch{}
   lines.push('[R'+(i+1)+'] '+(ids.includes(i+1)?'cited':'uncited')+' · '+r.kind+' · '+score);
 });
 return lines;
}
const api={collect,brief,input,audit,isCase,snapshot};
if(typeof module==='object')module.exports=api;else root.Study=api;
})(globalThis);
