const {app,session}=require('electron'),fs=require('fs'),path=require('path')
fs.mkdirSync('.luro-smoke',{recursive:true});
console.log=console.error=(...args)=>fs.appendFileSync('.luro-smoke/result.log',args.join(' ')+'\n')
app.getVersion=()=>require('./package.json').version;app.setPath('userData',path.resolve('.luro-smoke'))
app.whenReady().then(()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,cb)=>cb({cancel:true})))
app.on('browser-window-created',(e,w)=>{
 if(process.env.LURO_COMPACT)w.setSize(1000,680);
 w.webContents.on('console-message',(e)=>{if(e.level==='error') console.log(e.message.slice(0,140))})
 w.webContents.once('did-finish-load',()=>setTimeout(async()=>{
  try{
   for(const page of ['console','vault','download','upload','settings','history','help','library']){
    console.log(page,await w.webContents.executeJavaScript(`document.querySelector('[data-page="${page}"]').click();document.querySelector('.page:not([hidden])')?.id`))
    await new Promise(r=>setTimeout(r,350))
    fs.writeFileSync('.luro-smoke/'+page+'.png',(await w.webContents.capturePage()).resize({width:1100}).toPNG())
   }
   await w.webContents.executeJavaScript(`

applyMySaveSelection({entry:{storage:true,localSource:'pc',title:'PPSA01547',name:'Grand Theft Auto VI',id:'1234567890abcdef/PPSA01547',owner:'1234567890abcdef',files:[]},file:{file:'example.bin',size:1024}});
document.getElementById('saveMoreBtn').click();
const removal=document.getElementById('removeLocalGame');
if(!removal.getClientRects().length || removal.disabled)throw Error('Remove: '+removal.disabled+' '+removal.closest('[hidden]')?.id+' '+removal.closest('[hidden]')?.className+' '+document.getElementById('saveMoreBtn').disabled+' '+document.getElementById('saveMoreBtn').getAttribute('aria-expanded'));
closeExportMenu();
selectedLocalSave=null;
workspaceDetails={titleId:'PPSA01547',gameName:'Grand Theft Auto VI',files:[]};
selectedWorkspaceFile={path:'SARC0002',size:1024,readOnly:false};
selectedFileBytes=new Uint8Array(1024);
for(let i=0;i<1024;i++)selectedFileBytes[i]=(i*33+127)%251;
selectedFileBytes.set([19,12,0,0,65,22,0,0],48);
selectedFileBytes.set([250,0,0,0],32);
renderEditor(bytesToHex(selectedFileBytes),'hex',false);
if(document.getElementById('editorGameTitle').textContent!=='Grand Theft Auto VI (PPSA01547)')throw Error('Wrong game in editor');
`);
await new Promise(r=>setTimeout(r,300));
console.log('preview',await w.webContents.executeJavaScript(`
for(const [label,n] of [['Savings',3091],['Bank',5697]]){
document.getElementById('valueCurrent').value=String(n);
document.getElementById('valueFind').click();
document.querySelector('#studio input').value=label;
document.querySelector('#studio .btn-primary').click();
}
document.getElementById('valueCurrent').value='250';
document.getElementById('valueFind').click();
document.querySelector('#studio input').value='Cash';
document.querySelector('#studio .btn-primary').click();
if(document.querySelector('.studioCard:last-child strong')?.textContent!=='250')throw Error('Card not pinned');
document.getElementById('studioSwitch').click();
if(document.getElementById('fileEditor').hidden)throw Error('Show bytes failed');
document.getElementById('studioSwitch').click();
document.querySelector('.studioCard:last-child button').click();
document.querySelector('.studioForm button:nth-of-type(3)').click();
if(document.getElementById('valueNext').value!=='350')throw Error('Adjustment failed');
document.getElementById('valueNext').value='300';
document.getElementById('valueNext').dispatchEvent(new Event('input'));
document.getElementById("valueNext").focus();document.getElementById('valuePreview').textContent
`));
await new Promise(r=>setTimeout(r,200));fs.writeFileSync('.luro-smoke/editor.png',(await w.webContents.capturePage()).resize({width:1100}).toPNG());
const draft=await w.webContents.executeJavaScript(`
document.getElementById('valueApply').click();
if(document.querySelector('.studioCard:last-child strong').textContent!=='300')throw Error('Card stale');
[editorBytes()[32],editorBytes()[33],editorDirty,selectedFileBytes[32]].join(',')
`);
if(draft!=='44,1,true,250')throw Error('Draft verification failed: '+draft);console.log('Draft verified');
await w.webContents.executeJavaScript(`
pagedEditor={size:800000}; editorPageStart=65536;
renderEditor(bytesToHex(selectedFileBytes,editorPageStart),'hex',false);
if(document.querySelector('.studioCard'))throw Error('Section leak');
document.getElementById('valueCurrent').value='250';
document.getElementById('valueFind').click();
document.querySelector('#studio input').value='Test';
document.querySelector('#studio .btn-primary').click();
if(!document.querySelector('.studioCard')?.textContent.includes('0x10020'))throw Error('Paged offset incorrect');
if(document.querySelector('#studio').clientWidth<300)throw Error('Paged layout');
document.getElementById('studioSwitch').click();
if(getComputedStyle(document.getElementById('fileEditor')).visibility!=='visible')throw Error('Paged switch failed');
pagedEditor=null;
`);
console.log('Paged editor passed');
const {safeStorage}=require('electron');
   if(safeStorage.decryptString(safeStorage.encryptString('test-sample'))!=='test-sample')throw Error('Windows encryption test failed');
   console.log('Windows protected storage passed');
   console.log('Sign-in available',await w.webContents.executeJavaScript("!document.getElementById('linkStart').disabled"));
   app.exit(0)
  }catch(err){console.error(err);app.exit(1)}
 },1800))
})
setTimeout(()=>app.exit(2),14000)
require('./electron/main.cjs')

