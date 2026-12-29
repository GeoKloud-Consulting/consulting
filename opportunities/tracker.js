// Shared by the Apps Script feed and the snapshot builder. Output is allowlisted.
function publicListings(rows,day){
 const columns=['Title','Organisation','Category','Country','Location','Description','Eligibility','Funding details','Requirements','Required documents','Application deadline','Official application URL','Original source URL','Date discovered','Link check','Evidence URL','Evidence excerpt','Missing fields','Status','Change note','Last verified'];
 if(!rows.length||columns.some((name,i)=>rows[0][i]!==name))throw Error('Tracker columns changed. Review before publication.');
 const text=(v,n=220)=>String(v??'').trim().slice(0,n);
 const date=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v?v:'';
 const unique=new Map();
 for(const row of rows.slice(1)){
  const [title,organisation,category,country,location]=row.slice(0,5).map(v=>text(v));
  const raw=text(row[10]),deadline=date(raw),url=text(row[11],1800);
  if(row[18]!=='Published'||!/^ok(?: 200)?$/i.test(text(row[14]))||!title||!organisation||!category)continue;
  if(raw&&!deadline&&!/^rolling$/i.test(raw)||deadline&&deadline<day)continue;
  if(!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[/?#][^\s\\]*)?$/i.test(url)||/[?&](token|signature|key|access_token|password)=/i.test(url))continue;
  const id=[url,title.toLowerCase(),organisation.toLowerCase()].join('|');
  const item={title,organisation,category,country,location,description:text(row[5],650),deadline,rolling:/^rolling$/i.test(raw),url,added:date(text(row[13])),checked:date(text(row[20]))};
  if(!unique.has(id)||unique.get(id).checked<item.checked)unique.set(id,item);
 }
 return [...unique.values()];
}
if(typeof module==='object')module.exports=publicListings;
