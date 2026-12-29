(function(root){
'use strict';
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const category=s=>/scholar/i.test(s)?'Scholarships':/intern/i.test(s)?'Internships':/fellow/i.test(s)?'Fellowships':/grant/i.test(s)?'Grants':/job|consultancy/i.test(s)?'Jobs & consulting':/mentor/i.test(s)?'Mentorships':/training|programme|accelerator/i.test(s)?'Training & programmes':'Events & other calls';
const key=x=>[x.url,x.title,x.organisation].join('|');
function open(items,day){
 return items.filter(x=>x&&typeof x.title==='string'&&typeof x.organisation==='string'&&typeof x.category==='string'&&typeof x.url==='string'&&/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[/?#][^\s\\]*)?$/i.test(x.url)&&(!x.deadline||date(x.deadline)&&x.deadline>=day));
}
function filter(items,f,day,saved){
 return open(items,day).filter(x=>{
  if(f.saved&&!saved.has(key(x)))return false;
  if(f.category&&category(x.category)!==f.category)return false;
  if(f.remote&&!/\b(remote|home[ -]?based|work from home)\b/i.test([x.category,x.title,x.location,x.country].join(' ')))return false;
  if(f.window==='rolling'&&!x.rolling||f.window==='unknown'&&(x.rolling||x.deadline))return false;
  if(+f.window&&(!x.deadline||Date.parse(x.deadline)-Date.parse(day)>=Number(f.window)*86400000))return false;
  const words=[x.title,x.organisation,x.country,x.location,x.category,x.description].join(' ').toLowerCase();
  return f.query.trim().toLowerCase().split(/\s+/).every(w=>words.includes(w));
 }).sort((a,b)=>f.sort==='soon'?(a.deadline||'9999').localeCompare(b.deadline||'9999'):String(b.added).localeCompare(String(a.added)));
}
function totals(rows,programme){
 const countries=new Map();let count=0;
 for(const r of rows){
  if(programme&&r.programme!==programme)continue;
  if(!r.country||!Number.isSafeInteger(r.count)||r.count<1)throw Error('Invalid participation record.');
  count+=r.count;countries.set(r.country,(countries.get(r.country)||0)+r.count);
 }
 return {count,rows:[...countries].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))};
}
const el=(name,text)=>{const node=document.createElement(name);node.textContent=text;return node;};
const api={date,category,key,filter,totals,el};
if(typeof module==='object')module.exports=api;else root.GKCommunity=api;
})(globalThis);
