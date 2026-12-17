const {app,session}=require('electron'),fs=require('fs'),path=require('path')
console.log=console.error=(...args)=>fs.appendFileSync('.luro-smoke/result.log',args.join(' ')+'\n')
app.setPath('userData',path.resolve('.luro-smoke'))
app.whenReady().then(()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,cb)=>cb({cancel:true})))
app.on('browser-window-created',(e,w)=>{
 w.webContents.on('console-message',(e)=>{if(e.level==='error') console.log(e.message.slice(0,140))})
 w.webContents.once('did-finish-load',()=>setTimeout(async()=>{
  try{
   for(const page of ['console','vault','download','library','upload','settings']){
    console.log(page,await w.webContents.executeJavaScript(`document.querySelector('[data-page="${page}"]').click();document.querySelector('.page:not([hidden])')?.id`))
    await new Promise(r=>setTimeout(r,350))
    if(page==='console'||page==='vault')fs.writeFileSync('.luro-smoke/'+page+'.png',(await w.webContents.capturePage()).resize({width:900}).toPNG())
   }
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

