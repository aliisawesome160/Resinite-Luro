const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {checkForUpdates,failedAttempt,checkInstall}=require('../electron/updates.cjs');
const {stageUpdate,launchUpdate,cleanUpdates}=require('../electron/background_update.cjs');
const base='https://github.com/aliisawesome160/Resinite-Luro/releases';
const name='Resinite.Luro.Setup.exe';
function release(tag){
  return {tag_name:tag,html_url:base+'/tag/'+tag,body:'Changes '+tag,prerelease:true,
    assets:[{name,state:'uploaded',size:3,digest:'sha256:'+crypto.createHash('sha256').update('abc').digest('hex'),
      browser_download_url:base+'/download/'+tag+'/'+name}]};
}
function check(data,current='0.5.0'){
  return checkForUpdates(current,{fetchImpl:async()=>Response.json(data)});
}
test('preview order, notes, no downgrade or drafts',async()=>{
  const data=[release('v0.5.0'),release('v0.10.0'),release('v0.9.0'),{...release('v1.0.0'),draft:true}];
  const result=await check(data);
  assert.equal(result.currentNotes,'Changes v0.5.0');
  assert.equal(result.latestVersion,'0.10.0');
  assert.equal((await check(data,'0.10.0')).updateAvailable,false);
  assert.equal((await check(data,'1.0.0')).updateAvailable,false);
});
test('reject unrelated URLs and missing checksums',async()=>{
  for(const field of ['browser_download_url','digest']){
    const r=release('v0.6.0');r.assets[0][field]='https://example.org/';
    await assert.rejects(check([r]),/no verified/);
  }
});
test('validate staged bytes twice and request silent restart only for verified files',async t=>{
  const root=fs.mkdtempSync(path.join(require('os').tmpdir(),'luro-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const offer=await check([release('v0.6.0')]);
  const stage=body=>stageUpdate(offer,root,{fetchImpl:async()=>new Response(body)});
  await assert.rejects(stage('xyz'),/checksum/);
  assert.deepEqual(fs.readdirSync(root),[]);
  const staged=await stage('abc');
  assert(await failedAttempt(root,'0.6.0'));
  let calls=0;
  const spawnImpl=(file,args)=>{calls++;assert.equal(file,staged.filename);assert.deepEqual(args,['--updated','/S','--force-run']);return {on(){},unref(){}}};
  launchUpdate(staged,{spawnImpl});
  fs.writeFileSync(staged.filename,'xyz');
  assert.throws(()=>launchUpdate(staged,{spawnImpl}),/checksum/);
  assert.equal(calls,1);
  await cleanUpdates(root,'0.6.0');
  assert.equal(await failedAttempt(root,'0.6.0'),false);
  const exe=path.join(root,'Resinite Luro.exe');
  fs.writeFileSync(path.join(root,'Uninstall Resinite Luro.exe'),'');
  fs.mkdirSync(path.join(root,'resources'));
  const inventory=require('../build/inventory.cjs').inventory(root);
  fs.writeFileSync(path.join(root,'resources','install-files.json'),JSON.stringify([...inventory]));
  checkInstall(exe,path.dirname(root));
  // NSIS writes this file after the application inventory is generated.
  fs.copyFileSync('build/luro.ico',path.join(root,'uninstallerIcon.ico'));
  checkInstall(exe,path.dirname(root));
  fs.writeFileSync(path.join(root,'another.ico'),'personal');
  assert.throws(()=>checkInstall(exe,path.dirname(root)),/Extra/);
  fs.unlinkSync(path.join(root,'another.ico'));
  const nested=path.join(root,'resources','personal.txt');
  fs.writeFileSync(nested,'test');
  assert.throws(()=>checkInstall(exe,path.dirname(root)),/Extra/);
  fs.unlinkSync(nested);
  assert.throws(()=>checkInstall(exe,path.join(root,'saves')),/storage/);
  fs.writeFileSync(path.join(root,'personal'),'');
  assert.throws(()=>checkInstall(exe,path.dirname(root)),/Extra/);
});
test('wait for idle, allow Later and automatically start once after ten seconds',async()=>{
  const {JSDOM}=require('jsdom');
  const offer=await check([release('v0.6.0')]);
  for(const defer of [true,false]){
    const {window}=new JSDOM(fs.readFileSync('electron/index.html','utf8'));
    const d=window.document,dialog=d.querySelector('#updateRequiredDialog');
    dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false;
    let tick,idle=false,count=0;
    window.setInterval=fn=>{tick=fn;return 1};window.clearInterval=()=>{tick=null};
    const prompt=require('../electron/update_prompt.js').create(d,{canPresent:()=>idle,onDownload:async()=>{count++;return {staged:true}}});
    prompt.offer(offer);assert(!dialog.open);idle=true;prompt.present();assert(dialog.open);
    for(let i=0;i<9;i++)tick();
    assert.equal(count,0);
    if(defer){d.querySelector('#updateRequiredLater').click();assert(!dialog.open);assert(!prompt.offer(offer));}
    else tick();
    assert.equal(count,defer?0:1);assert(!tick);
    prompt.dispose();window.close();
  }
});
