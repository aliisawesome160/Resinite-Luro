(()=>{
 const el=id=>document.getElementById(id);
 const go=name=>document.querySelector('.nav-item[data-page="'+name+'"]').click();
 document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>go(b.dataset.route));
 const list=el('vaultItems'), note=el('vaultNote');
 const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n};
 let revision=0;
 async function refresh(){
   const request=++revision;
   el('vaultRefresh').disabled=true;
   list.replaceChildren();
   note.textContent='Reading backup folders…';
   try{
     const saves=await window.luroVault.list();
     if(request!==revision)return;
     const rows=document.createDocumentFragment();
     note.textContent=saves.length?saves.length+' backup'+(saves.length===1?'':'s')+' • newest first':'No backups yet. Download a save to create your first one.';
     for(const s of saves){
       const row=text('article','');row.className='card vaultRow';
       const info=text('div','');
       info.append(text('strong',s.game),text('p',s.title+'  ·  '+new Date(s.date).toLocaleString()));
       const state=text('p','Not checked this session');state.setAttribute('role','status');
       const check=text('button','Check files'),open=text('button','Open folder');
       check.onclick=async()=>{
         check.disabled=true;state.textContent='Comparing SHA-256 hashes…';state.className='';
         try{
           const result=await window.luroVault.check(s.id);
           state.textContent=['Original','Working'].map(k=>k+(result[k]?' matches':' missing or changed')).join('  /  ');
           state.className=result.Original&&result.Working?'valid':'warning';
         }catch{state.textContent='Cannot verify receipt. Keep your console save.';state.className='warning'}
         finally{check.disabled=false}
       };
       open.onclick=async()=>{try{await window.luroVault.open(s.id)}catch{state.textContent='Check privacy mode and the save folder.'}};
       info.append(state);row.append(info,check,open);rows.append(row);
     }
     list.replaceChildren(rows);
   }catch{
     if(request!==revision)return;
     note.textContent='Cannot read backups. Check your save folder in Settings.';
   }finally{
     if(request===revision)el('vaultRefresh').disabled=false;
   }
 }
 el('vaultRefresh').onclick=refresh;
 document.querySelector('[data-page="vault"]').addEventListener('click',refresh);
 document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>document.querySelector('.page-scroll').scrollTop=0));
})();

;(()=>{
  const title=document.getElementById('pageTitle');
  function syncPage(){
    const page=document.body.dataset.uiPage;
    const nav=Array.from(document.querySelectorAll('.nav-item[data-page]'));
    const current=nav.find(button=>button.dataset.page===page);
    title.textContent=current?.textContent.trim() || document.querySelector('.page:not([hidden]) h2')?.textContent || 'Resinite Luro';
    title.previousElementSibling.textContent=['help','settings'].includes(page)?'System':'Workspace';
    for(const button of nav){
      if(button===current) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  new MutationObserver(syncPage).observe(document.body,{attributes:true,attributeFilter:['data-ui-page']});
  syncPage();
})();
