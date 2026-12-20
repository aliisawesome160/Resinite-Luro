const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {createReadStream} = require('node:fs');

async function directories(root,regex) {
  let entries;
  try { entries = await fs.readdir(root,{withFileTypes:true}); }
  catch(e){ if(e.code==='ENOENT') return []; throw e; }
  return entries.filter(d=>d.isDirectory() && !d.isSymbolicLink() && regex.test(d.name)).map(d=>d.name);
}

async function scan(root) {
  const base=path.join(root,'Luro Backups'), result=[];
  if((await fs.lstat(base).catch(e=>{if(e.code!=='ENOENT')throw e}))?.isSymbolicLink()) throw Error('Choose a local backup folder.');
  for(const host of await directories(base,/^[a-f0-9]{12}$/i))
    for(const account of await directories(path.join(base,host),/^[a-f0-9]{16}$/i))
      for(const title of await directories(path.join(base,host,account),/^PPSA\d{5}$/)){
        const parent=path.join(base,host,account,title);
        const names=await directories(parent,/^save-[\w-]+$/);
        // Limit outstanding filesystem requests even for large backup folders.
        for(let start=0;start<names.length;start+=8){
          const batch=await Promise.all(names.slice(start,start+8).map(async name=>{
            const dir=path.join(parent,name), stat=await fs.lstat(dir);
            if(!stat.isDirectory() || stat.isSymbolicLink())throw Error('Backup folder changed.');
            const id=createHash('sha256').update(dir).digest('hex');
            return {id,dir,host,account,title,date:stat.birthtimeMs};
          }));
          result.push(...batch);
        }
      }
  return result.sort((a,b)=>b.date-a.date);
}

async function regular(file){
  const s=await fs.lstat(file);
  if(!s.isFile() || s.isSymbolicLink()) throw Error('Invalid file');
  return s;
}

async function verifyBackup(record){
  const {dir,account,host,title}=record, receipt=path.join(dir,'receipt.json');
  if((await regular(receipt)).size>4194304) throw Error('Invalid receipt');
  const r=JSON.parse(await fs.readFile(receipt,'utf8'));
  if(r.console!==host || r.account!==account || r.title!==title || !r.files || !Object.keys(r.files).length) throw Error('Receipt mismatch');
  const results={};
  for(const kind of ['Original','Working']){
    try {
      const folder=path.join(dir,kind);
      if(!(await fs.lstat(folder)).isDirectory() || (await fs.readdir(folder)).length!==Object.keys(r.files).length) throw Error();
      for(const [name,expected] of Object.entries(r.files)){
        if(!/^[^\\/:*?"<>|\x00-\x1f]+$/.test(name) || /[. ]$/.test(name)) throw Error();
        const file=path.join(folder,name);
        await regular(file);
        const hash=createHash('sha256');
        for await(const bytes of createReadStream(file)) hash.update(bytes);
        if(hash.digest('hex')!==expected) throw Error();
      }
      results[kind]=true;
    } catch { results[kind]=false; }
  }
  return results;
}
// Keep only the most recent listing. Never trust a path from the renderer or
// reuse a previous verification result when a user checks a backup.
function createBackupList() {
  let currentRoot, records = new Map(), revision = 0;
  async function list(root) {
    const request = ++revision;
    records.clear();
    currentRoot = undefined;
    const items = await scan(root);
    if (request === revision) {
      currentRoot = root;
      records = new Map(items.map(item => [item.id, item]));
    }
    return items;
  }

  async function lookup(root, id) {
    const item = records.get(id);
    const request = revision;
    if (!item || currentRoot !== root) throw Error('Refresh backups and try again.');
    let folder = root;
    for (const part of ['Luro Backups', item.host, item.account, item.title, path.basename(item.dir)]) {
      folder = path.join(folder, part);
      const stat = await fs.lstat(folder);
      if (!stat.isDirectory() || stat.isSymbolicLink() || (folder === item.dir && stat.birthtimeMs !== item.date)) {
        throw Error('Backup folder changed. Refresh backups and try again.');
      }
    }
    if (revision !== request || records.get(id) !== item) throw Error('Refresh backups and try again.');
    return item;
  }
  return {list, lookup};
}

module.exports={scan,verifyBackup,createBackupList};
