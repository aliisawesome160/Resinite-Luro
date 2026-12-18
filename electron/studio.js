(function(root){
  const el=(tag,text='',className='')=>{
    const n=document.createElement(tag);
    n.className=className;
    n.textContent=text;
    return n;
  };
  function button(label,action,cls=''){
    const n=el('button',label,cls);
    n.type='button';
    n.onclick=action;
    return n;
  }
  function slot(game,path){
    const name=path.split('/').pop();
    if(/^Grand Theft Auto VI\b/i.test(game)){
      if(/^memory\.dat$/i.test(name))return 'Autosave';
      const match=/^SARC(\d{4})$/i.exec(name);
      if(match)return 'Manual save '+(Number(match[1])+1);
    }
    if(/Requiem/i.test(game)){
      if(/^data00-1\.bin$/i.test(name))return 'System profile';
      if(/^data00-20\.bin$/i.test(name))return 'Bonus shop';
      const slot=/^data0(\d+)Slot\.bin$/i.exec(name);
      if(slot)return 'Story slot '+Number(slot[1]);
    }
    return name;
  }
  function read(bytes,pin){
    const fmt=/^([iu])(8|16|32)$/.exec(pin.type);
    if(!fmt || !Number.isSafeInteger(pin.offset) || pin.offset<0 ||
       pin.offset+Number(fmt[2])/8>bytes.length)throw Error('Offset outside this file.');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    return view['get'+(fmt[1]==='u'?'Uint':'Int')+fmt[2]](pin.offset,pin.order==='le');
  }
  const pins=new Map();
  let workspace;
  function slots(id,details,open){
    const rail=document.getElementById('slotStrip');
    rail.replaceChildren();
    if(workspace!==id){pins.clear();workspace=id}
    if(!id || !details)return;
    const files=details.files.filter(root.DownloadEdit.editable);
    for(const file of files.slice(0,60)){
      const game=root.GameIdentity.fileGame(details,file.path);
      const name=slot(game,file.path);
      const item=button('',()=>open(file));
      item.title=game+' / '+file.path;
      item.append(el('small',name==='Autosave'?'EDIT AUTO  /  MAY OVERWRITE':'EDIT FILE  \u2197'),
        el('strong',name),el('span',file.path+'  \u00b7  '+file.size.toLocaleString()+' B'));
      rail.append(item);
    }
    if(files.length>60)rail.append(el('span','See all files below'));
  }
  function accounts(select){
    const rail=document.getElementById('profileStrip');
    function render(){
      rail.replaceChildren();
      if(select.options.length<3)return;
      for(const opt of select.options){
        const b=button(opt.textContent,()=>{
          if(select.disabled)return;
          select.value=opt.value;
          select.dispatchEvent(new Event('change'));
          render();
        });
        b.disabled=select.disabled;
        b.setAttribute('aria-pressed',String(opt.selected));
        rail.append(b);
      }
    }
    new MutationObserver(render).observe(select,{childList:true,attributes:true,attributeFilter:['disabled']});
    select.addEventListener('change',render);
    render();
  }
  function mount(doc,api,tools){
    const by=id=>doc.getElementById(id);
    const panel=by('studio'), toggle=by('studioSwitch');
    const hero=el('div','','studioHero'), title=el('h2'), summary=el('span');
    hero.append(el('small','RESINITE   /   VALUE STUDIO'),title,summary);
    const tabs=el('div','','studioRail'), grid=el('div','','studioGrid');
    const name=el('input'), category=el('select'), info=el('span');
    name.maxLength=32;
    name.placeholder='Field name';
    name.setAttribute('aria-label','Field name');
    category.setAttribute('aria-label','Category');
    for(const label of ['Money','Inventory','Stats','Vehicles','Progress','Other'])category.add(new Option(label,label));
    const key=()=>JSON.stringify([api.file(),api.start()]);
    const offsetText=n=>'0x'+(n+api.start()).toString(16).toUpperCase();
    let group='All',list=[];
    const add=button('Pin value',()=>{
      const pin=tools.selection();
      if(!pin || api.blocked())return;
      if(!name.value.trim()){name.focus();info.textContent='Give this field a name first.';return}
      const index=list.findIndex(p=>p.offset===pin.offset);
      list[index<0?list.length:index]={...pin,label:name.value.trim(),category:category.value};
      pins.set(key(),list);
      group=category.value;
      name.value='';
      refresh();
    },'btn-primary');
    const adjust=[1,100,1000].map(n=>button('+'+n,()=>{
      if(tools.selection()&&!api.blocked())tools.adjust(n);
    }));
    const form=el('div','','studioForm');
    form.append(category,name,add,...adjust);
    info.setAttribute('role','status');
    panel.append(hero,form,info,tabs,grid);
    function controls(){
      const pin=tools.selection();
      for(const n of [add,...adjust])n.disabled=!pin;
      info.textContent=pin?'Selected '+offsetText(pin.offset)+'  /  Check this offset before pinning or editing.':'Search for a known number and choose a matching offset to pin it.';
    }
    function refresh(){
      grid.replaceChildren();
      tabs.replaceChildren();
      controls();
      let bytes;
      try{if(list.length)bytes=api.bytes()}catch{info.textContent='Check the hex draft before viewing cards.';return}
      const labels=['All',...new Set(list.map(p=>p.category))];
      if(!labels.includes(group))group='All';
      for(const label of labels){
        const tab=button(label,()=>{group=label;refresh()});
        tab.setAttribute('aria-pressed',String(label===group));
        tabs.append(tab);
      }
      tabs.append(el('span',api.paged()?'Section '+offsetText(0)+' only':'Pins last until you close this workspace.'));
      for(const pin of list){
        if(group!=='All'&&pin.category!==group)continue;
        const card=el('div','','studioCard');
        const remove=button('\u00d7',()=>{list.splice(list.indexOf(pin),1);refresh()});
        remove.setAttribute('aria-label','Unpin '+pin.label);
        const edit=button('',()=>{
          if(api.blocked())return;
          tools.load(pin,read(api.bytes(),pin));
          controls();
          name.value=pin.label;
          category.value=pin.category;
        });
        edit.append(el('small',pin.category+'   /   '+pin.type+' '+pin.order),el('span',pin.label));
        try{edit.append(el('strong',read(bytes,pin).toLocaleString()))}
        catch{edit.disabled=true;edit.append(el('span','Outside draft'))}
        edit.append(el('span',offsetText(pin.offset)+'    \u00b7    Edit  \u2197'));
        card.append(edit,remove);
        grid.append(card);
      }
      if(!list.length){
        for(const [label,copy] of [['Money','Balances and cash'],['Inventory','Item counts'],['Stats','Skills and levels']]){
          const b=button('',()=>{category.value=label;by('valueCurrent').focus()},'studioChoice');
          b.append(el('small','+  ADD FIELD'),el('strong',label),el('span',copy));
          grid.append(b);
        }
      }
    }
    function view(on){
      panel.hidden=!on;
      by('fileEditor').hidden=on&&!api.paged();
      panel.parentElement.classList.toggle('studioPaged',on&&api.paged());
      toggle.textContent=on?'Show bytes':'Value cards';
      if(on)refresh();
    }
    toggle.onclick=()=>view(panel.hidden);
    root.Studio.raw=()=>view(false);
    function reset(){
      const stayRaw=api.paged() && panel.hidden && !toggle.hidden;
      toggle.hidden=!api.available();
      list=pins.get(key())||[];
      group='All';
      name.value='';
      category.selectedIndex=0;
      const label=slot(by('editorGameTitle').textContent,api.file()||'');
      title.textContent=label;
      summary.textContent=label==='Autosave'?'The game may overwrite this slot. Keep a backup.':'Manual field mapping   /   Verify each offset in this file.';
      view(!toggle.hidden&&!stayRaw);
    }
    return {reset,refresh,controls,active:()=>!panel.hidden};
  }
  const api={slot,read,accounts,slots,mount};
  if(typeof module==='object')module.exports=api;
  else root.Studio=api;
})(globalThis);
