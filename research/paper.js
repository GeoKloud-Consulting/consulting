(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const local=location.protocol==='http:'&&['localhost','127.0.0.1'].includes(location.hostname);
  let ready=false, generating=false, register=[], controller=null;
  const draft=$('paper-draft');
  function update(){ $('paper-generate').disabled=!ready||generating;$('paper-clear').disabled=generating;$('paper-cancel').hidden=!generating;$('paper-copy').disabled=!draft.value.trim()||generating;$('paper-download').disabled=!draft.value.trim()||generating; }
  async function check(){
    ready=false;update();
    if(!local){$('paper-engine-status').textContent='Public site: no hosted AI engine is connected. Publication search is available; use the local setup to generate a draft.';$('paper-reconnect').disabled=true;return;}
    $('paper-engine-status').textContent='Checking local Ollama model…';
    try{
      const response=await fetch('/api/research/health',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error();
      const data=await response.json();ready=data.ready===true;
      $('paper-engine-status').textContent=ready?'Connected to local '+data.model+'. No hosted AI call.':'Local model not ready. Start Ollama and install '+data.model+'.';
    }catch{$('paper-engine-status').textContent='Local writing bridge not found. Start the documented local server instead of a static web server.';}
    update();
  }
  function renderReview(result){
    register=result.sourceRegister;
    $('paper-warnings').replaceChildren(...result.warnings.map(w=>{const li=document.createElement('li');li.textContent=w;return li;}));
    $('paper-sources').replaceChildren(...register.map(s=>{const li=document.createElement('li');li.textContent=s.id+' — '+s.reference+' | '+s.evidence;return li;}));$('paper-register').hidden=!register.length;
  }
  $('paper-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!ready||generating)return;
    if(draft.value.trim()&&!window.confirm('Replace the existing draft? Download or copy your current work first.'))return;
    const values={topic:$('paper-topic').value,objective:$('paper-objective').value,methods:$('paper-methods').value,findings:$('paper-findings').value,evidence:$('paper-evidence').value,section:$('paper-section').value};
    try{PaperCore.prepareInput(values);}catch(error){$('paper-status').textContent=error.message;return;}
    generating=true;update();$('paper-status').textContent='Writing with the local model. This may take several minutes…';controller=new AbortController();
    try{
      const response=await fetch('/api/research/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values),signal:controller.signal});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'Generation failed.');
      if(typeof result.draft!=='string'||!Array.isArray(result.sourceRegister)||!Array.isArray(result.warnings))throw new Error('Invalid writing engine response.');
      draft.value=result.draft;renderReview(result);$('paper-status').textContent='Draft generated. Verify the evidence and edit before export.';
    }catch(error){$('paper-status').textContent=error.message;}finally{generating=false;controller=null;update();}
  });
  draft.addEventListener('input',update);
  $('paper-clear').addEventListener('click',()=>{if(!window.confirm('Clear all study information and the draft?'))return;$('paper-form').reset();draft.value='';renderReview({sourceRegister:[],warnings:[]});$('paper-status').textContent='Study and draft cleared.';update();});
  $('paper-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(PaperCore.exportDraft(draft.value,register));$('paper-status').textContent='Draft and source register copied.';}catch{$('paper-status').textContent='Clipboard unavailable. Download your manuscript instead.';}});
  $('paper-download').addEventListener('click',()=>{const blob=new Blob([PaperCore.exportDraft(draft.value,register)],{type:'text/markdown;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='geokloud-manuscript-draft.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  $('paper-cancel').addEventListener('click',()=>controller?.abort());
  $('paper-reconnect').addEventListener('click',check);
  const DOI=/^10\.\d{4,9}\/[\S]+$/;
  $('literature-form').addEventListener('submit',async e=>{
    e.preventDefault();
    const query=$('literature-query').value.trim();if(!query)return;
    const button=$('literature-search'),results=$('literature-results'),status=$('literature-status');
    button.disabled=true;results.replaceChildren();status.textContent='Searching Crossref…';
    try{
      const url=new URL('https://api.crossref.org/works');url.searchParams.set('query.bibliographic',query);url.searchParams.set('rows','10');url.searchParams.set('select','DOI,title,author,published,container-title');
      const response=await fetch(url,{signal:AbortSignal.timeout(18000),credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw new Error();
      const data=await response.json();
      const items=(data.message?.items||[]).filter(item=>typeof item.DOI==='string'&&DOI.test(item.DOI)&&Array.isArray(item.title)&&item.title[0]);
      for(const item of items){
        const card=document.createElement('article');card.className='paper-publication';
        const title=document.createElement('h3');title.textContent=item.title[0];
        const meta=document.createElement('p');const authors=(item.author||[]).slice(0,4).map(a=>[a.given,a.family].filter(Boolean).join(' ')).join(', ');
        meta.textContent=[authors,item.published?.['date-parts']?.[0]?.[0],item['container-title']?.[0]].filter(Boolean).join(' · ');
        const link=document.createElement('a');link.href='https://doi.org/'+encodeURI(item.DOI).replace(/#/g,'%23').replace(/\?/g,'%3F');link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open source DOI: '+item.DOI;
        card.append(title,meta,link);results.append(card);
      }
      status.textContent=items.length?items.length+' publications found. Read the papers before using them as evidence.':'No matching publications.';
    }catch{status.textContent='Publication search unavailable. Try again or use the DOI checker.';}finally{button.disabled=false;}
  });
  check();
})();
