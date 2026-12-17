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
   for(const page of ['console','vault','download','library','upload','settings','history','help']){
    console.log(page,await w.webContents.executeJavaScript(`document.querySelector('[data-page="${page}"]').click();document.querySelector('.page:not([hidden])')?.id`))
    await new Promise(r=>setTimeout(r,350))
    fs.writeFileSync('.luro-smoke/'+page+'.png',(await w.webContents.capturePage()).resize({width:1100}).toPNG())
   }
   await w.webContents.executeJavaScript(`
document.querySelector('[data-page="library"]').click();
selectedWorkspaceFile={path:'example.bin',size:1024,readOnly:false};
selectedFileBytes=new Uint8Array(1024);
for(let i=0;i<1024;i++)selectedFileBytes[i]=(i*33+127)%251;
selectedFileBytes.set([250,0,0,0],32);
renderEditor(bytesToHex(selectedFileBytes),'hex',false);
`);
await new Promise(r=>setTimeout(r,300));
console.log('preview',await w.webContents.executeJavaScript(`
document.getElementById('valueCurrent').value='250';
document.getElementById('valueFind').click();
document.getElementById('valueNext').value='300';
document.getElementById('valueNext').dispatchEvent(new Event('input'));
document.getElementById("valueNext").focus();document.getElementById('valuePreview').textContent
`));
await new Promise(r=>setTimeout(r,200));fs.writeFileSync('.luro-smoke/editor.png',(await w.webContents.capturePage()).resize({width:1100}).toPNG());
const draft=await w.webContents.executeJavaScript(`
document.getElementById('valueApply').click();
[editorBytes()[32],editorBytes()[33],editorDirty,selectedFileBytes[32]].join(',')
`);
if(draft!=='44,1,true,250')throw Error('Draft verification failed: '+draft);console.log('Draft verified');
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

