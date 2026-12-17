// Fixed-width integers only. Never mutate the source buffer or change its size.
(function(root) {
  const formats = {
    u8:[1,'Uint8',0,255], u16:[2,'Uint16',0,65535], u32:[4,'Uint32',0,4294967295],
    i8:[1,'Int8',-128,127], i16:[2,'Int16',-32768,32767], i32:[4,'Int32',-2147483648,2147483647]
  };
  function encode(raw, type, order) {
    if (!Object.hasOwn(formats,type) || !['le','be'].includes(order)) throw Error('Choose a numeric format.');
    const [size,name,min,max]=formats[type], n=Number(raw);
    if (!/^-?\d+$/.test(String(raw).trim()) || n<min || n>max)
      throw Error('Enter a whole number from '+min+' to '+max+'.');
    const bytes=new Uint8Array(size);
    new DataView(bytes.buffer)['set'+name](0,n,order==='le');
    return bytes;
  }
  function matches(bytes,pattern) {
    const offsets=[];
    for(let i=0;i<=bytes.length-pattern.length;i++){
      if(bytes[i]===pattern[0] && pattern.every((b,j)=>bytes[i+j]===b)){
        offsets.push(i);
        if(offsets.length===101)break;
      }
    }
    return offsets;
  }
  function change(bytes,offset,from,to){
    if(!Number.isInteger(offset)||offset<0||offset+from.length>bytes.length||from.length!==to.length||
       !from.every((b,i)=>b===bytes[offset+i])) throw Error('The value changed. Search again.');
    const next=bytes.slice();
    next.set(to,offset);
    return next;
  }
  function mount(doc,api){
    const by=id=>doc.getElementById(id);
    const panel=by('valuePanel'), type=by('valueType'),order=by('valueOrder'),find=by('valueFind');
    const current=by('valueCurrent'), next=by('valueNext'), select=by('valueMatches');
    const status=by('valueMessage'), apply=by('valueApply'), preview=by('valuePreview');
    let search;
    const cards = root.Studio.mount(doc, api, {
      selection:()=> search && search.revision===api.revision() && select.value!==''
        ? {offset:Number(select.value),type:type.value,order:order.value} : null,
      load(pin, value){
        clear();
        type.value=pin.type;
        order.value=pin.order;
        current.value=String(value);
        next.value='';
        search={from:encode(value,pin.type,pin.order),value,revision:api.revision()};
        select.disabled=false;
        select.replaceChildren(new Option(hex(pin.offset),pin.offset));
        status.textContent='Verify the offset before applying.';
        next.focus();
      },
      adjust(n){
        next.value=String((next.value===''?search.value:Number(next.value))+n);
        show();
      }
    });
    const hex=n=>'0x'+n.toString(16).toUpperCase().padStart(8,'0');
    function clear(){
      select.replaceChildren(new Option('Find a value first',''));
      select.disabled=true;apply.disabled=true;search=null;preview.textContent='';
      cards.controls();
      status.textContent=api.paged()?'Search covers the loaded section only.':'Check the offset before applying a change.';
    }
    function reset(){
      panel.hidden=!api.available();
      cards.reset();
      current.value='';next.value='';clear();
    }
    function show(){
      apply.disabled=true;preview.textContent='';
      if(!search || select.value==='')return;
      const offset=Number(select.value);
      cards.controls();
      if(next.value==='')return;
      try{
        const bytes=encode(next.value,type.value,order.value);
        preview.textContent=search.value+'  \u2192  '+Number(next.value)+' at '+hex(api.start()+offset);
        apply.scrollIntoView({block:"nearest"});
        apply.disabled=api.blocked() || search.value===Number(next.value);
      }catch(e){preview.textContent=e.message}
    }
    function locate(){
      clear();
      if(api.blocked()||!api.available())return;
      try{
        const from=encode(current.value,type.value,order.value);
        const offsets=matches(api.bytes(),from);
        if(!offsets.length){status.textContent='No matches. Check the format or loaded section.';return}
        search={from,value:Number(current.value),revision:api.revision()};
        select.disabled=false;
        select.replaceChildren(new Option('Choose a match',''),...offsets.slice(0,100).map(n=>new Option(hex(api.start()+n),n)));
        status.textContent=(offsets.length>100?'First 100 matches':offsets.length===1?'1 match':offsets.length+' matches')+
          (api.paged()?' in this section.':'.')+' Verify the offset.';
        if(offsets.length===1)select.selectedIndex=1;
        show();
      }catch(e){status.textContent=e.message}
    }
    for(const input of [type,order,current])input.addEventListener('input',clear);
    current.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();locate()}});
    next.addEventListener('input',show);
    find.addEventListener('click',locate);
    select.addEventListener('change',()=>{
      show();
      cards.controls();
      if(!cards.active() && search && select.value!=='' && !api.blocked())api.select(Number(select.value),search.from.length);
    });
    apply.addEventListener('click',()=>{
      if(!search || api.blocked() || select.value==='' || !api.available())return;
      try{
        if(search.revision!==api.revision())throw Error('The draft changed. Search again.');
        const offset=Number(select.value), value=encode(next.value,type.value,order.value);
        const bytes=change(api.bytes(),offset,search.from,value);
        const summary=preview.textContent;
        api.write(bytes);
        if(!cards.active())api.select(offset,value.length);
        else cards.refresh();
        clear();
        status.textContent=summary+'. Draft updated. Save changes to keep it.';
      }catch(e){clear();status.textContent=e.message}
    });
    reset();
    return {reset,clear};
  }
  const api={encode,matches,change,mount};
  if(typeof module==='object')module.exports=api;
  else root.ValueEditor=api;
})(globalThis);
