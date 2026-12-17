const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter,once}=require('node:events');
const {spawn}=require('node:child_process');
const {watchBackend,guardOutput}=require('../electron/pipes.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {scan,verifyBackup}=require('../electron/luro_backups.cjs');
const {createHash}=require('node:crypto');
test('launcher disconnect does not mask unrelated errors',()=>{
  const s=new EventEmitter();guardOutput(s);
  s.emit('error',{code:'EPIPE'});
  assert.throws(()=>s.emit('error',new Error('other failure')),/other failure/);
});
test('real child survives a closed stdout reader',async()=>{
  const c=spawn(process.execPath,['-e',`
    require('./electron/pipes.cjs').guardOutput(process.stdout);
    process.stdin.once('data',()=>{console.log('test');setTimeout(()=>process.exit(0),150)});
  `]);
  const done=once(c,'exit'); c.stdout.destroy();c.stdin.end('start');
  assert.equal((await done)[0],0);
});
test('lost backend stops only its transfer, late errors are ignored',()=>{
  for(const kind of ['download','pairing','upload']){
    const stdin=new EventEmitter(),session={process:{stdin},kind};
    let count=0;
    watchBackend(session,(err,owner)=>{assert.equal(owner,session);assert.match(err.message,/disconnected/);count++});
    stdin.emit('error',{code:'EPIPE'});session.canceled=true;
    stdin.emit('error',{code:'EPIPE'});assert.equal(count,1);
  }
});
test('backup view distinguishes working copy damage from original damage',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'luro-test-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const host='ABCDEF000000',account='0000000000000001',title='PPSA00000';
 const dir=path.join(root,'Luro Backups',host,account,title,'save-a');
 for(const type of ['Original','Working']){
   await fs.mkdir(path.join(dir,type),{recursive:true});
   await fs.writeFile(path.join(dir,type,'save.bin'),'sample');
 }
 await fs.writeFile(path.join(dir,'receipt.json'),JSON.stringify({console:host,account,title,files:{'save.bin':createHash('sha256').update('sample').digest('hex')}}));
 const [record]=await scan(root);
 assert.deepEqual(await verifyBackup(record),{Original:true,Working:true});
 await fs.writeFile(path.join(dir,'Working','save.bin'),'edited');
 assert.deepEqual(await verifyBackup(record),{Original:true,Working:false});
 await fs.unlink(path.join(dir,'Original','save.bin'));
 assert.deepEqual(await verifyBackup(record),{Original:false,Working:false});
});
