(function(root){
  const by=id=>document.getElementById(id);
  const editable=file=>!file.readOnly && !file.protected && !/(^|\/)sce_sys\//i.test(file.path);
  function publishedFiles(batch,inventory){
    const files=[];
    for(const item of batch){
      const entries=inventory.entries.filter(e=>e.storage && e.localSource==='pc' &&
        e.owner.toLowerCase()===item.account.toLowerCase() && e.title===item.title);
      if(entries.length!==1)continue;
      const entry=entries[0];
      for(const file of entry.files){
        if(item.files.includes(file.file))files.push({entry,file,root:inventory.root});
      }
    }
    return files;
  }
  function find(choice,inventory){
    if(choice.root!==inventory.root)return null;
    const {entry,file}=choice;
    return publishedFiles([{account:entry.owner,title:entry.title,files:[file.file]}],inventory)
      .find(s=>s.entry.id===entry.id && s.file.size===file.size && s.file.modifiedAt===file.modifiedAt);
  }
  function tile(save,label,click){
    const button=document.createElement('button');
    button.type='button';
    for(const [tag,text] of [['small',label+'  \u2197'],['strong',save.entry.name||save.entry.title],
      ['span',(/requiem/i.test(save.entry.name) && /--1$/.test(save.file.file)?'System profile / ': /requiem/i.test(save.entry.name) && /--20$/.test(save.file.file)?'Bonus shop / ':'')+save.file.file],['span',save.entry.owner+'   /   '+(save.file.size/1048576).toFixed(1)+' MiB']]){
      const node=document.createElement(tag);
      node.textContent=text;
      button.append(node);
    }
    button.onclick=click;
    return button;
  }
  let choices=[];
  const api={
    batch:null,pending:null,editable,publishedFiles,find,
    clear(){
      choices=[];
      api.batch=api.pending=null;
      by('editArrival').hidden=true;
      by('localFinishDownloadBtn').textContent='Finish download session';
      by('arrivalFiles').replaceChildren();
    },
    capture(event,entries,requested){
      const ids=new Set((event.entryIds||requested).map(String));
      if(event.published?.length || entries.some(e=>e.kind==='save' && ids.has(String(e.id))))
        api.batch=event.published||[];
    },
    valid(choice){return choices.includes(choice)},
    prompt(choice){
      const file=document.documentElement.classList.contains('youtube-mode')?'the selected save':choice.file.file;
      return 'Finish Data Transfer and restart the PS5? Luro will send '+file+
        ' ('+(choice.entry.name||choice.entry.title)+') to GarlicSaves for decryption and open the editor. No changes will be uploaded to your console.';
    },
    async show(batch){
      if(accountClosing)return;
      api.batch=batch;
      showLibraryWorkspace();
      const area=by('editArrival'),rail=by('arrivalFiles'),note=by('arrivalNote');
      area.classList.remove('withLibrary');
      area.hidden=false;
      rail.replaceChildren();
      note.textContent='Checking downloaded saves...';
      area.scrollIntoView({block:'nearest'});
      try{
        // The library and the arrival cards describe the same completed download.
        // Opening a file still requests a fresh inventory before acting on a choice.
        const request=window.saveTransfer.storageInventory();
        void refreshPublishedSaves(request);
        const inventory=await request;
        if(api.batch!==batch || accountClosing)return;
        choices=publishedFiles(batch,inventory);
        const finish=browseSessionActive;
        if(finish && choices.length)by('localFinishDownloadBtn').textContent='Finish without editing';
        note.textContent=choices.length
          ? finish?'Finish & edit restarts the PS5 and opens the working copy through GarlicSaves. You can also return to Download for more saves.'
            :'Choose a working copy to decrypt with GarlicSaves.'
          :'No exact file match. Finish any open transfer and select your local copy below.';
        if (!choices.length || !finish) area.classList.add('withLibrary');
        else area.classList.remove('withLibrary');
        for(const choice of choices){
          rail.append(tile(choice,finish?'Finish & edit':'Decrypt & edit',()=>{
            if(!api.valid(choice)||activeTransfer)return;
            if(finish)void finishDownloadSession(choice);
            else void openDownloadedSave(choice);
          }));
        }
        if(finish && choices.length===1 && currentPage==='library' && !decryptedWorkspace &&
           !document.querySelector('dialog[open]'))void finishDownloadSession(choices[0]);
      }catch(error){
        if(api.batch!==batch || accountClosing)return;
        area.classList.add('withLibrary');
        note.textContent='Could not load downloaded saves. '+error.message;
      }
    },
    shortcuts(saves){
      const rail=by('quickEdits');
      rail.replaceChildren();
      for(const save of saves.filter(s=>s.entry.storage).sort((a,b)=>b.file.modifiedAt-a.file.modifiedAt).slice(0,12)){
        rail.append(tile(save,'Decrypt & edit',async()=>{
          if(!saveControlsBlocked() && await selectMySave(save))myControls.mySaveDecryptBtn.click();
        }));
      }
    }
  };
  if(typeof module==='object')module.exports=api;
  else root.DownloadEdit=api;
})(globalThis);
