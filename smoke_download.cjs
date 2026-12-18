// Isolated Electron handoff test. No console, account or network access.
const {app,ipcMain,session}=require('electron');
const fs=require('fs'),path=require('path');
const dir=path.resolve('.luro-smoke','download-test');
fs.mkdirSync(dir,{recursive:true});
app.setPath('userData',dir);
app.getVersion=()=>require('./package.json').version;
const log=message=>fs.appendFileSync(path.join(dir,'result.log'),String(message)+'\n');
const owner='1234567890abcdef',title='PPSA01547',name='Grand Theft Auto VI';
const file={file:'sample.bin',size:1024,modifiedAt:1000};
const entry={owner,title,name,id:owner+'/'+title,storage:true,localSource:'pc',files:[file,{...file,file:'old.bin'}]};
const inventory={root:dir,entries:[entry],users:[{id:owner,name:'Sample'}],warnings:[]};
let prompts=0,finished=0,jobs=0;
function mock(channel,fn){ipcMain.removeHandler(channel);ipcMain.handle(channel,(_,arg)=>fn(arg))}
app.whenReady().then(()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,cb)=>cb({cancel:true})));
app.on('browser-window-created',(_,w)=>{
  w.webContents.on('console-message',e=>{if(e.level==='error')log(e.message)});
  w.webContents.once('did-finish-load',()=>setTimeout(async()=>{
    const run=code=>w.webContents.executeJavaScript(code);
    async function wait(condition){
      for(let i=0;i<80;i++){
        if(await condition())return;
        await new Promise(r=>setTimeout(r,50));
      }
      throw Error('Timed out '+condition+' '+await run('[currentPage,activeTransfer,myControls.mySavesStatus.textContent].join(" ")'));
    }
    try{
      mock('storage:inventory',()=>inventory);
      mock('app:confirm',msg=>{if(!msg.includes('sample.bin')||!msg.includes('restart'))throw Error('Missing confirmation');return ++prompts>1});
      mock('transfer:finish',()=>{finished++});
      mock('save-editor:local-file',opts=>{
        if(opts.filename!==file.file||opts.entryId!==entry.id)throw Error('Wrong save');
        return ['synthetic-input'];
      });
      mock('save-editor:job',opts=>{
        if(opts.operation!=='decrypt'||opts.inputs[0]!=='synthetic-input')throw Error('Wrong job');
        jobs++;
        return {workspace:'mock',info:{gameName:name,titleId:title,accountId:owner,files:[
          {path:'sce_sys/param.sfo',protected:true,size:80},{path:'SARC0001',size:1024}]}};
      });
      mock('save-editor:game',()=>({unsupported:true}));
      mock('save-editor:read',()=>({data:Buffer.alloc(1024).toString('base64')}));
      await run(`showPage('download');activeTransfer='download';browseSessionActive=true;requestedDownloadIds=[1];
        receiveTransferEvent({type:'downloaded',entryIds:[1],message:'Downloaded',published:[{account:'${owner}',title:'${title}',files:['sample.bin']}]});
        receiveTransferEvent({type:'ready',message:'Ready'});`);
      await wait(async()=>prompts===1&&await run('!finishConfirmationPending'));
      if(finished||jobs||!await run("currentPage==='library' && document.querySelectorAll('#arrivalFiles button').length===1"))throw Error('Cancel or routing failed');
      log('PASS cancel and exact match');
      await new Promise(r=>setTimeout(r,450));
      if(!await run("document.querySelector('#arrivalFiles button').getClientRects().length"))throw Error('Edit action hidden');
      fs.writeFileSync('.luro-smoke/arrival.png',(await w.webContents.capturePage()).resize({width:1000}).toPNG());
      await run("document.querySelector('#arrivalFiles button').click()");
      await wait(()=>finished===1);
      if(jobs)throw Error('Decrypted before disconnect');
      await run("receiveTransferEvent({type:'done',message:'Finished'})");
      await wait(()=>run("!activeTransfer && myControls.fileEditorDialog.open && selectedWorkspaceFile.path==='SARC0001' && !myControls.saveFileBtn.disabled"));
      if(jobs!==1)throw Error('Duplicate decrypt');
      log('PASS download to editable file');
      app.exit(0);
    }catch(e){log(e.stack);app.exit(1)}
  },1700));
});
setTimeout(()=>app.exit(2),17000);
require('./electron/main.cjs');
