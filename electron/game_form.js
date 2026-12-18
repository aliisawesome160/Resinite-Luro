(()=>{
  const by=id=>document.getElementById(id);
  const dialog=by('gameForm');
  const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  const button=(text,onclick)=>Object.assign(node('button',text),{type:'button',onclick});
  document.querySelectorAll('.gameCredit a').forEach(a=>a.onclick=e=>{
    e.preventDefault();
    window.saveTransfer.openReleaseLink(a.href);
  });

  function open(model,root,file,advanced,saved,dirty){
    const nav=dialog.querySelector('nav'), search=dialog.querySelector('input');
    const cards=by('gameCards'), hint=by('gameHint'), apply=by('gameApply');
    const status=dialog.querySelector('[role=status]');
    const slot=window.Studio.slot(model.game,file.path);
    let group=model.fields[0].group, draft=new Map(), busy=false;
    const valid=(f,n)=>Number.isSafeInteger(n) && n>=f.min && n<=f.max;
    const value=f=>draft.has(f.id)?draft.get(f.id):f.value;
    function sync(message){
      const invalid=model.fields.some(f=>draft.has(f.id) && !valid(f,value(f)));
      dirty(busy || draft.size>0);
      apply.disabled=busy || !draft.size || invalid;
      by('gameUndo').disabled=busy || !draft.size;
      status.textContent=message || (invalid?'Check the highlighted values.':draft.size?
        draft.size+' pending change'+(draft.size===1?'':'s'):'Local working copy');
    }
    function change(f,n,card){
      if(n===f.value)draft.delete(f.id);
      else draft.set(f.id,n);
      card.classList.toggle('changed',draft.has(f.id));
      card.classList.toggle('invalid',!valid(f,n));
      sync();
    }
    function card(f){
      const box=node('article','');
      box.append(node('small',f.detail),node('h3',f.label));
      if(f.readonly){
        box.append(node('strong',f.display || f.value.toLocaleString()),node('small','Read only'));
      }else if(f.options || f.unlock){
        const input=node('select','');
        input.setAttribute('aria-label',f.label);
        for(const [id,name] of Object.entries(f.options || {0:'Locked',1:'Unlock'}))
          input.add(new Option(name,id));
        input.value=String(value(f));
        input.onchange=()=>change(f,Number(input.value),box);
        box.append(input);
      }else{
        const input=Object.assign(node('input',''),{type:'number',min:f.min,max:f.max,step:1,required:true});
        input.setAttribute('aria-label',f.detail+' '+f.label);
        input.value=Number.isFinite(value(f))?value(f):'';
        input.oninput=()=>change(f,input.valueAsNumber,box);
        const set=n=>{input.value=n;input.oninput()};
        const row=node('div','');
        const step=f.max<=100?1:f.group==='Money'?1000:100;
        row.append(button('+'+step,()=>set(Math.min(f.max,(Number.isFinite(input.valueAsNumber)?input.valueAsNumber:f.value)+step))),
          button('Max',()=>set(f.max)),button('Undo',()=>set(f.value)));
        box.append(input,row,node('small','Saved '+f.value.toLocaleString()+'  /  Editor cap '+f.max.toLocaleString()));
      }
      if(draft.has(f.id))change(f,value(f),box);
      cards.append(box);
    }
    function draw(){
      const q=search.value.trim().toLowerCase();
      nav.replaceChildren();
      for(const name of new Set(model.fields.map(f=>f.group))){
        const tab=button(name,()=>{search.value='';group=name;draw()});
        tab.setAttribute('aria-pressed',!q && group===name);
        nav.append(tab);
      }
      cards.replaceChildren();
      by('gameScroll').scrollTop=0;
      const items=model.fields.filter(f=>q?[f.label,f.detail,f.group,f.display].join(' ').toLowerCase().includes(q):f.group===group);
      hint.textContent=q?items.length+' matches across categories':({
        Customization:'Unavailable records are marked invalid in this profile and cannot be changed.',
        Loadout:'Choose from already unlocked entries for each set. Labels are game IDs.',
        Money:items.length===1?'The editor cap is a precaution. Keep an independent backup.':'Choose the balance you recognize. Editor caps may exceed in-game limits.',
        Players:model.game.includes('Grand Theft')?'Experimental. Ability and skill values can only be raised.':'Character and model IDs are shown where detected. Only mapped stats can be changed.',
        'Bonus shop':'Shop records show claim status only.',
      }[group] || 'Only recognized records are shown.');
      const eligible=items.filter(f=>f.unlock && !f.readonly);
      if(eligible.length)hint.append(button('Unlock eligible ('+eligible.length+')',()=>{
        eligible.forEach(f=>draft.set(f.id,1));draw();sync();
      }));
      items.forEach(card);
    }
    function refresh(message){
      by('gameHeading').textContent=model.game;
      by('gameSlot').textContent='SAVE EDITOR   /   '+slot;
      const first=model.fields[0];
      by('gameSummary').textContent=(first.group==='Money'?first.label+'  '+first.value.toLocaleString()+'   /   ':'')+
        model.fields.length+' records'+(slot==='Autosave'?'   /   The next autosave can replace these edits.':'');
      draft.clear();search.value='';draw();sync(message);
    }
    async function close(next){
      if(busy || (draft.size && !await confirmSaveAction('Discard your unsaved game changes?')))return;
      dirty(false);dialog.close();
      if(next)await next();
    }
    dialog.oncancel=e=>{e.preventDefault();close()};
    by('gameClose').onclick=()=>close();
    by('gameAdvanced').onclick=()=>close(advanced);
    by('gameUndo').onclick=()=>refresh();
    search.oninput=draw;
    apply.onclick=async()=>{
      if(apply.disabled || busy)return;
      busy=true;dialog.inert=true;sync('Verifying changes...');
      try{
        const result=await window.saveEditor.game({root,path:file.path,digest:model.digest,changes:Object.fromEntries(draft)});
        if(!result.workspace)throw Error();
        model=result;saved(result.workspace);
        refresh('Saved locally. Close to continue to Save & encrypt.');
      }catch{status.textContent='Could not verify changes. Reopen the file and check the values.'}
      finally{busy=false;dialog.inert=false;sync(status.textContent)}
    };
    refresh();dialog.showModal();
  }
  window.GameForm={open};
})();
