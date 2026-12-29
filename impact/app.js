'use strict';
const $=id=>document.getElementById(id),{el,totals}=GKCommunity;
function display(record){
 const all=totals(record.rows,'');
 $('period').textContent=record.year+' programme participation';
 for(const p of new Set(record.rows.map(r=>r.programme)))$('programme').add(new Option(p,p));
 const source=el('a','GeoKloud Academy');source.href=record.source;
 $('source').append('Source · ',source,' · Country breakdown recorded '+record.asOf+'. Counts are programme participations and may include the same person more than once.');
 $('note').textContent=all.count===record.headline?'The breakdown matches the published headline.':'Reconciliation pending. The Academy headline gives '+record.headline+', while the country entries sum to '+all.count+'. Figures below use the country entries.';
 for(const row of record.outcomes){
   const box=el('div',row.label);
   if(Number.isInteger(row.value)&&row.value>=0&&row.verifiedOn&&row.evidence?.startsWith('https://')){
     const a=el('a','Source · '+row.verifiedOn);a.href=row.evidence;
     box.append(el('strong',row.value),a);
   }else box.append(el('strong','Awaiting verification'));
   $('outcomes').append(box);
 }
 function render(){
   const selected=$('programme').value,{rows,count}=totals(record.rows,selected);
   $('metrics').replaceChildren();$('countries').replaceChildren();
   for(const [label,value] of [['Recorded participations',count],['Countries represented',rows.length],['Programme groups',selected?1:new Set(record.rows.map(r=>r.programme)).size]]){
     const box=el('div',label);box.prepend(el('strong',value));$('metrics').append(box);
   }
   for(const [country,n] of rows){
     const tr=el('tr',''),td=el('td',''),meter=el('meter','');
     meter.max=count;meter.value=n;meter.setAttribute('aria-label',country+' share');
     td.append(meter,String(n));tr.append(el('td',country),td);$('countries').append(tr);
   }
   $('csv').onclick=()=>{
    const escape=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
    const lines=[['Year','As of','Programme','Country','Participations','Headline','Country sum (all)','Source'],...rows.map(([country,n])=>[record.year,record.asOf,selected||'All programmes',country,n,record.headline,all.count,record.source])];
    const a=el('a','');a.href=URL.createObjectURL(new Blob([lines.map(l=>l.map(escape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    a.download='GeoKloud-impact-'+record.year+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
   };
 }
 $('programme').onchange=render;render();$('csv').disabled=$('print').disabled=false;$('print').onclick=()=>window.print();
}
fetch('records.json').then(r=>r.json()).then(display).catch(()=>{$('note').textContent='Impact record unavailable. Please try again later.';});
