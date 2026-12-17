const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'), fs=require('node:fs/promises'),os=require('node:os');
const {remove}=require('../electron/local_removal.cjs');
async function fixture(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'luro-remove-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const account='1234567890abcdef',title='PPSA01547',host='ABCDEF123456';
  const library=path.join(root,'Saves',account,title);
  const other=path.join(root,'Saves','8888888888888888',title);
  const backup=path.join(root,'Luro Backups',host,account,title,'save-test');
  const files=[];
  for(const dir of [library,other,path.join(backup,'Original'),path.join(backup,'Working')]){
    await fs.mkdir(dir,{recursive:true});
    await fs.writeFile(path.join(dir,'sample.bin'),'test');
  }
  await fs.writeFile(path.join(backup,'receipt.json'),JSON.stringify({console:host,account,title,files:{'sample.bin':'sample'}}));
  await fs.writeFile(path.join(backup,'..','latest'),'save-test');
  const file='sample.bin',s=await fs.stat(path.join(library,file));
  files.push({file,size:s.size,modifiedAt:s.mtimeMs});
  return {root,entry:{id:account+'/'+title,files},library,backup,other};
}
const accept={ready(){},confirm:async()=>true,trash:async()=>assert.fail('Unexpected recycle')};
test('cancel preserves local game and backups',async t=>{
 const {root,entry,library,backup}=await fixture(t);
 assert.equal(await remove(root,entry,{...accept,confirm:async()=>false}),false);
 await fs.access(library);await fs.access(backup);
});
test('one recyclable bundle contains only matching game and account',async t=>{
 const {root,entry,library,backup,other}=await fixture(t);
 const bundle=path.join(root,'simulated-bin');
 assert(await remove(root,entry,{...accept,confirm:async p=>{
   assert.equal(p.count,1);assert.equal(p.game,'Grand Theft Auto VI');return true;
 },trash:dir=>fs.rename(dir,bundle)}));
 for(const original of [library,backup]){
   await assert.rejects(fs.access(original),{code:'ENOENT'});
   await fs.access(path.join(bundle,path.relative(root,original)));
 }
 await fs.access(path.join(other,'sample.bin'));
});
test('refuse changed files, extra backup content and untrusted IDs',async t=>{
 const {root,entry,backup,library}=await fixture(t);
 await assert.rejects(remove(root,{...entry,id:'../PPSA01547'},accept),/Select/);
 await assert.rejects(remove(root,entry,{...accept,confirm:async()=>{
   await fs.writeFile(path.join(backup,'personal.txt'),'unrelated');return true;
 }}),/Unexpected files/);
 await fs.access(library);await fs.access(backup);
});
test('restore library and backups on recycle failure',async t=>{
 const {root,entry,library,backup}=await fixture(t);
 await assert.rejects(remove(root,entry,{...accept,trash:async()=>{throw Error('bin unavailable')}}),/preserved/);
 await fs.access(path.join(library,'sample.bin'));await fs.access(path.join(backup,'receipt.json'));
});
test('include the same account across consoles and keep different titles',async t=>{
 const {root,entry,backup,library}=await fixture(t);
 const second=backup.replace('ABCDEF123456','111111111111');
 await fs.cp(backup,second,{recursive:true});
 const receipt=path.join(second,'receipt.json');
 await fs.writeFile(receipt,(await fs.readFile(receipt,'utf8')).replace('ABCDEF123456','111111111111'));
 const separate=library.replace('PPSA01547','PPSA07411');
 await fs.mkdir(separate);
 const bundle=path.join(root,'bin');
 await remove(root,entry,{...accept,confirm:async p=>{assert.equal(p.count,2);return true},trash:dir=>fs.rename(dir,bundle)});
 await fs.access(path.join(bundle,path.relative(root,second)));
 await fs.access(separate);
});
test('a changed library file after confirmation cancels the operation',async t=>{
 const {root,entry,backup,library}=await fixture(t);
 await assert.rejects(remove(root,entry,{...accept,confirm:async()=>{
   await fs.appendFile(path.join(library,'sample.bin'),'changed');return true;
 }}),/Save changed/);
 await fs.access(backup);
 await fs.access(library);
});
