(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.GKResearch;
const label={apa:'APA',harvard:'Harvard',ieee:'IEEE',vancouver:'Vancouver'};
const fold=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim();
const yearOf=s=>s.match(/\b(?:18|19|20)\d{2}[a-z]?\b/i)?.[0].toLowerCase();
const prefix=/^\s*(?:\[R?(\d{1,4})\]|\((\d{1,4})\)|(\d{1,4})[.)])\s*/i;
const surname=/^[\p{L}][\p{L}'’\-]*/u;
function split(text){
 const clean=text.replace(/\r\n?/g,'\n').trim();
 const heading=[...clean.matchAll(/^\s*(?:\d+(?:\.\d+)*\.?\s+)?(?:references(?: cited)?|bibliography|works cited|literature cited|reference list)\s*:?\s*$/gim)].at(-1);
 if(!heading)return {body:clean,refs:''};
 const tail=clean.slice(heading.index+heading[0].length).trim().split(/\n(?:appendix(?: [A-Z])?|acknowledg[e]?ments|supplementary materials?)\s*\n/i)[0];
 const lines=tail.split('\n').map(x=>x.trim()).filter(Boolean);
 const numbered=lines.some(line=>prefix.test(line)),rows=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  const author=/^[\p{Lu}][\p{L}'’\-]+(?:,|\s+[A-Z]\.)/u.test(line);
  const starts=numbered?prefix.test(line):author||(!/^https?:|^doi\b/i.test(line)&&yearOf(line)&&i&&/[.]$/.test(lines[i-1]));
  if(!rows.length||starts)rows.push(line);
  else rows[rows.length-1]+=' '+line;
 }
 return {body:clean.slice(0,heading.index).trim(),refs:rows.join('\n')};
}
function doiOf(s){
 const match=s.match(/\b10\.\d{4,9}\/[^\s<>"\u201c\u201d]+/i);
 if(!match)return '';
 let doi=match[0].replace(/[.,;:\]]+$/,'');
 while(doi.endsWith(')')&&doi.split(')').length>doi.split('(').length)doi=doi.slice(0,-1);
 try{return core.normalizeDoi(doi);}catch{return '';}
}
function numeric(body,style){
 const found=new Set();
 const groups=body.matchAll(/\[([Rr\d,\s–—-]+)\]|\(([\d,\s–—-]+)\)/g);
 for(const m of groups){
  if(m[2]&&(style!=='vancouver'||yearOf(m[2])))continue;
  for(const item of (m[1]||m[2]).split(',')){
   const parts=item.trim().match(/^R?(\d{1,4})(?:\s*[-–—]\s*R?(\d{1,4}))?$/i);
   if(!parts)continue;
   const a=+parts[1],b=+(parts[2]||a);
   if(a<1||b<a||b-a>500)continue;
   for(let n=a;n<=b;n++)found.add(String(n));
  }
 }
 return found;
}
function authorDates(body){
 const found=new Set();
 function add(name,year){found.add(fold(name)+' '+year.toLowerCase());}
 for(const m of body.matchAll(/\(([^()\n]{1,600})\)/g)){
  for(const part of m[1].split(';')){
   const first=part.trim().replace(/^(?:see|e\.g\.,?|cf\.)\s+/i,'').match(surname)?.[0];
   if(!first||!yearOf(part))continue;
   for(const y of part.matchAll(/\b(?:18|19|20)\d{2}[a-z]?\b/gi))add(first,y[0]);
  }
 }
 for(const m of body.matchAll(/([\p{Lu}][\p{L}'’\-]+)(?:\s+(?:et al\.?|(?:and|&)\s+[\p{Lu}][\p{L}'’\-]+))?\s*\(((?:18|19|20)\d{2}[a-z]?)\b/gu))add(m[1],m[2]);
 return found;
}
function audit(body,refs,style='auto'){
 if(!body.trim()||!refs.trim())throw Error('Check both fields. Paste the bibliography separately if its heading was missed.');
 if(body.length>600000||refs.length>300000)throw Error('Review a smaller section (600,000 body and 300,000 reference characters maximum).');
 const lines=refs.trim().split(/\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>1000)throw Error('Review up to 1,000 references per batch.');
 if(style==='auto')style=lines.some(l=>/^\[R?\d+\]/i.test(l))||/\[R?\d+(?:\s*[,–-]\s*R?\d+)*\]/i.test(body)?'ieee':lines.some(l=>prefix.test(l))||/\(\d{1,3}\)/.test(body)?'vancouver':'apa';
 if(!Object.hasOwn(label,style))throw Error('Choose a citation style.');
 const numbered=['ieee','vancouver'].includes(style),cited=numbered?numeric(body,style):authorDates(body);
 const autoNumber=numbered&&!lines.some(l=>prefix.test(l));
 const counts=new Map(),dois=new Map();
 const entries=lines.map((raw,i)=>{
  const m=raw.match(prefix),text=raw.replace(prefix,''),author=text.match(surname)?.[0],year=yearOf(text),doi=doiOf(text);
  const id=numbered?(m?String(Number(m[1]||m[2]||m[3])):autoNumber?String(i+1):''):(author&&year?fold(author)+' '+year:'');
  if(id)counts.set(id,(counts.get(id)||0)+1);
  if(doi)dois.set(doi,(dois.get(doi)||0)+1);
  return {raw,id,doi,year,author,line:i+1,flags:[]};
 });
 for(const row of entries){
  if(!row.id)row.flags.push(numbered?'Missing reference number':'Author or year could not be read');
  else{
   if(counts.get(row.id)>1)row.flags.push(numbered?'Repeated reference number':'Ambiguous author and year');
   if(cited.size&&!cited.has(row.id))row.flags.push('No matching citation detected');
  }
  if(row.doi&&dois.get(row.doi)>1)row.flags.push('Repeated DOI');
  if((row.raw.match(/\b10\.\d{4,9}\//g)||[]).length>1)row.flags.push('Multiple DOI strings on one line · only the first is checked');
  if(!row.doi&&/(?:doi\s*:|doi\.org\/|\b10\.\d+\/)/i.test(row.raw))row.flags.push('Check DOI format');
 }
 return {style,entries,citations:[...cited],missing:[...cited].filter(k=>!counts.has(k)),autoNumber,online:'Local checks only'};
}
function citation(record,style,id){
 const {authors,title,year,publication,volume,issue,pages,doi}=record;
 if(!title||!year||!authors?.length||!authors.every(a=>a.name))return '';
 const names=authors.map(a=>{
  if(!a.family)return a.name;
  const given=a.name.endsWith(a.family)?a.name.slice(0,-a.family.length).trim():a.name.split(',')[1]?.trim();
  if(!given)return a.name;
  const initials=given.split(/\s+/).map(n=>n[0]+'.').join(' ');
  if(style==='ieee')return initials+' '+a.family;
  if(style==='vancouver')return a.family+' '+initials.replace(/[. ]/g,'');
  return a.family+', '+initials;
 });
 const last=names.pop(),by=names.length?names.join(', ')+(style==='vancouver'?', ':style==='apa'?', & ':' and ')+last:last;
 const work=String(title).replace(/\.$/,''),link='https://doi.org/'+doi;
 const journal=[publication,volume&&volume+(issue?'('+issue+')':''),pages].filter(Boolean).join(', ');
 if(style==='ieee')return '['+id+'] '+by+', “'+work+'”, '+[publication,volume&&'vol. '+volume,issue&&'no. '+issue,pages&&'pp. '+pages,year].filter(Boolean).join(', ')+', doi: '+doi+'.';
 if(style==='vancouver')return id+'. '+by+'. '+work+'. '+(publication?publication+'. ':'')+year+(volume?';'+volume+(issue?'('+issue+')':''):'')+(pages?':'+pages:'')+'. doi: '+doi+'.';
 if(style==='harvard')return by+' ('+year+') ‘'+work+'’, '+(journal?journal+'. ':'')+link;
 return by+' ('+year+'). '+work+'. '+(journal?journal+'. ':'')+link;
}
function assess(row,record,style){
 if(record.state!=='found'){
  row.lookup=record.state==='not_found'?'No record found in Crossref or DataCite':'Registry unavailable · retry later';
  if(record.state==='not_found')row.flags.push('Unresolved DOI · verify against the publisher');
  return;
 }
 row.lookup=record.registry+' · '+(record.authors?.[0]?.name||'Author unavailable')+' · '+(record.title||'Title unavailable')+' · '+(record.year||'Year unavailable');
 const text=' '+fold(row.raw.replace(prefix,'').split(/https?:\/\/doi\.org|\b10\.\d{4,9}\//i)[0])+' ';
 const mismatches=[];
 const family=record.authors?.[0]?.family;
 if(!family||!record.year||!record.title)row.flags.push('Incomplete registry metadata');
 if(family&&!(' '+text.trim().slice(0,110)+' ').includes(' '+fold(family)+' '))mismatches.push('first author');
 if(record.year&&row.year&&String(record.year)!==row.year.slice(0,4))mismatches.push('year');
 if(record.title&&!text.includes(' '+fold(record.title)+' '))mismatches.push('title');
 if(mismatches.length)row.flags.push('Check possible metadata mismatch · '+mismatches.join(', '));
 for(const notice of record.notices||[])row.flags.push((/retract/i.test(notice.type)?'Retraction reported':String(notice.type))+' · '+(notice.doi||'check publisher'));
 if(record.noticeFor?.length)row.flags.push('This record is an update notice for '+record.noticeFor.map(n=>n.doi||'another work').join(', '));
 if(!record.notices?.length&&!record.noticeFor?.length)row.lookup+=record.registry==='Crossref'?' · No linked update returned':' · Retraction status unavailable';
 if(!record.notices?.length&&!record.noticeFor?.length&&!/[a-z]$/i.test(row.year||'')&&(!['ieee','vancouver'].includes(style)||row.id)){
  row.suggestion=citation(record,style,row.id);
 }
}
async function verify(result,lookup=core.lookupDoi,progress=()=>{},active=()=>true,pause=()=>new Promise(r=>setTimeout(r,500))){
 const ids=[...new Set(result.entries.map(r=>r.doi).filter(Boolean))];
 let done=0;
 for(const doi of ids){
  if(!active())return;
  progress(done+1,ids.length);
  let record;
  try{record=await lookup(doi);}catch{record={state:'unavailable'};}
  if(!active())return;
  for(const row of result.entries)if(row.doi===doi)assess(row,record,result.style);
  if(++done<ids.length)await pause();
 }
 result.online=done+' distinct DOI lookup(s) attempted';
}
const limitations='Pattern-based review. Check extraction, author names and formatting manually. A missing record or mismatch does not establish fabrication. Update coverage is incomplete. This review cannot establish that a source supports a claim or rule out plagiarism.';
function report(result){
 const {style,entries,missing,citations,online}=result;
 return ['GeoKloud Consulting | Research integrity review',new Date().toISOString(),label[style]+' · '+entries.length+' references · '+citations.length+' distinct citation keys',online,
 citations.length?'Unmatched citations: '+(missing.join(', ')||'None detected'):'No citations recognised. Check style and extraction.',
 result.autoNumber?'Numbering inferred from entry order. Check against original document.':'',limitations,...entries.flatMap(r=>['','Entry '+r.line+' · '+r.raw,r.flags.join(' | ')||'No local issue detected',r.lookup||(r.doi?'DOI not checked':'No DOI detected'),r.suggestion?'Suggested reference: '+r.suggestion:'',r.accepted?'Suggestion selected for export':''])].join('\n');
}
function bibliography(result){return result.entries.map(r=>r.accepted&&r.suggestion?r.suggestion:r.raw).join('\n');}
const api={split,audit,assess,verify,report,bibliography,label,limitations};
if(typeof module==='object')module.exports=api;else root.GKIntegrity=api;
})(globalThis);
