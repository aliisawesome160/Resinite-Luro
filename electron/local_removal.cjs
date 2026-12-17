const fs=require('node:fs/promises');
const path=require('node:path');
const {isDeepStrictEqual}=require('node:util');
const {supported,titleName}=require('./titles.cjs');

async function directory(dir,optional=false) {
  const stat=await fs.lstat(dir).catch(e=>{if(!optional || e.code!=='ENOENT')throw e;});
  if(!stat)return null;
  if(!stat.isDirectory() || stat.isSymbolicLink())throw Error('Linked or invalid save folder. Nothing removed.');
  return (await fs.readdir(dir)).sort();
}

async function plan(root,entry) {
  const [account,title,...extra]=String(entry.id).split('/');
  if(extra.length || !/^[a-f0-9]{16}$/i.test(account) || !supported(title) || !entry.files.length)
    throw Error('Select one downloaded PS5 game.');
  const folders=[], stamps=[], names=new Set();
  async function file(dir,name){
    const s=await fs.lstat(path.join(dir,name));
    if(!s.isFile() || s.isSymbolicLink())throw Error('Unexpected file or link. Nothing removed.');
    stamps.push([dir,name,s.ino,s.size,s.mtimeMs,s.ctimeMs]);
    return s;
  }
  function check(actual,expected){
    if(!isDeepStrictEqual(actual,expected.sort()))throw Error('Unexpected files or changed save data. Refresh the library before deleting.');
  }
  const saves=path.join(root,'Saves');
  await directory(root);
  await directory(saves);
  await directory(path.join(saves,account));
  const game=path.join(saves,account,title);
  check(await directory(game),entry.files.map(f=>f.file));
  for(const item of entry.files){
    const stat=await file(game,item.file);
    if(stat.size!==item.size || stat.mtimeMs!==item.modifiedAt) throw Error('Save changed. Refresh the library.');
    names.add(item.file);
  }
  folders.push(game);
  const vault=path.join(root,'Luro Backups');
  let count=0;
  for(const host of (await directory(vault,true))||[]){
    if(!/^[a-f0-9]{12}$/i.test(host))continue;
    const consoleDir=path.join(vault,host);
    await directory(consoleDir);
    const user=path.join(consoleDir,account);
    if(!await directory(user,true))continue;
    const group=path.join(user,title);
    const items=await directory(group,true);
    if(!items)continue;
    for(const id of items){
      if(id==='latest'){await file(group,id);continue;}
      if(!/^save-[\w-]+$/.test(id))throw Error('Unexpected backup content. Nothing removed.');
      const snapshot=path.join(group,id);
      check(await directory(snapshot),['Original','Working','receipt.json']);
      if((await file(snapshot,'receipt.json')).size>4194304)throw Error('Invalid receipt.');
      const receipt=JSON.parse(await fs.readFile(path.join(snapshot,'receipt.json'),'utf8'));
      if(receipt.account!==account.toLowerCase() || receipt.title!==title || receipt.console!==host || !receipt.files)
        throw Error('Backup identity mismatch. Nothing removed.');
      for(const kind of ['Original','Working']){
        const dir=path.join(snapshot,kind);
        const files=await directory(dir);
        check(files,Object.keys(receipt.files));
        for(const name of files){await file(dir,name); names.add(name);}
      }
      count++;
    }
    folders.push(group);
  }
  return {account,title,game:titleName(title),folders,stamps,names:[...names],count};
}

// A single Recycle Bin item keeps all snapshots and their original relative paths together.
async function remove(root,entry,{confirm,trash,ready}) {
  const before=await plan(root,entry);
  if(!await confirm(before))return false;
  if(!isDeepStrictEqual(before,await plan(root,entry)))throw Error('Save data changed. Review the selection again.');
  ready();
  const bundle=await fs.mkdtemp(path.join(root,'Luro removed '+before.title+'-'));
  const moved=[],parents=new Set();
  try {
    for(const source of before.folders) {
      const dest=path.join(bundle,path.relative(root,source));
      const parent=path.dirname(dest);
      await fs.mkdir(parent,{recursive:true});
      for(let dir=parent;dir!==bundle;dir=path.dirname(dir))parents.add(dir);
      await fs.rename(source,dest);
      moved.push([source,dest]);
    }
    await trash(bundle);
    return true;
  }catch(error){
    let failed=false;
    for(const [source,dest] of moved.reverse()){
      try{
        if(await directory(source,true))throw Error('Destination occupied');
        await fs.rename(dest,source);
      }catch{failed=true;}
    }
    for(const folder of [...parents].sort((a,b)=>b.length-a.length))await fs.rmdir(folder).catch(()=>{});
    await fs.rmdir(bundle).catch(()=>{});
    if(failed)throw Error('Rollback incomplete. Check '+path.basename(bundle)+' in Save storage before continuing.');
    throw Error('Could not recycle the selection. Local files were preserved.');
  }
}
module.exports={remove,plan};

