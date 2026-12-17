const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {receipts,processReturn,checkStage,sha}=require('../electron/luro_return.cjs');
const {inspectInputs}=require('../electron/save_platform.cjs');
async function fixture(t) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'luro-result-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const api=receipts(dir,{encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()});
  const record={console:'AABBCCDDEEFF',user:'00000001',account:'1234567800001234',title:'PPSA00001',
    snapshot:'save-one',files:{slot:'original'},current:{slot:'original'}};
  const steps=[];
  const ops={
    signal:new AbortController().signal,
    async run(operation,image){
      steps.push(operation);
      if(operation==='resign')assert.equal(image,path.join(dir,'encrypted'));
      return {output:operation+'.zip'};
    },
    async unpack(job,label){
      const file=path.join(dir,label);
      const bytes=Buffer.alloc(4096);
      bytes.write('pfsSKKey',0x800);
      bytes.write(label,0x900);
      await fs.writeFile(file,bytes);
      return file;
    },
    async inspect(file){assert.equal((await inspectInputs([file])).platform,'ps5')},
    async recheck(){steps.push('backup')},
    async remember(hash){steps.push('record');await api.remember(record,'slot',hash)}
  };
  return {api,record,steps,ops};
}
test('only the final hosted image is approved for its original download',async t=>{
  const {api,record,steps,ops}=await fixture(t);
  assert.deepEqual(await api.verify(record),[]);
  const result=await processReturn(ops);
  assert.deepEqual(steps,['encrypt','resign','backup','record']);
  record.current.slot=await sha(result.output);
  assert.deepEqual(await api.verify(record),['slot']);
  for(const field of ['console','account','title','user','snapshot'])
    await assert.rejects(api.verify({...record,[field]:'other'}));
  await assert.rejects(api.verify({...record,files:{slot:'changed backup'}}));
  await fs.appendFile(result.output,'damaged');
  record.current.slot=await sha(result.output);
  await assert.rejects(api.verify(record));
});
test('resign failure, malformed image, cancellation or backup change cannot approve output',async t=>{
  for (const mode of ['resign','inspect','cancel','recheck']){
    const {ops,steps}=await fixture(t);
    if(mode==='cancel') ops.signal=AbortSignal.abort();
    else if(mode==='resign') ops.run=async op=>{if(op==='resign')throw Error('rejected');return {}};
    else ops[mode]=async()=>{throw Error('invalid')};
    await assert.rejects(processReturn(ops));
    assert(!steps.includes('record'));
  }
});
test('the staged manifest must match exactly, including paths and every file',()=>{
 const record={title:'PPSA00001',user:'00000001',current:{slot:'digest'}};
 const item={file:'slot',sha256:'digest',path:'/user/home/00000001/savedata_prospero/PPSA00001/slot'};
 checkStage(record,{1:{files:[item]}});
 for(const files of [[],[item,item],[{...item,sha256:'changed'}],[{...item,path:'/other'}]])
   assert.throws(()=>checkStage(record,{1:{files}}));
 assert.throws(()=>checkStage(record,{1:{files:[item]},2:{files:[]}}));
});
