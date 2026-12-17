const test=require('node:test');
const assert=require('node:assert/strict');
const {slot,read}=require('../electron/studio.js');
const {encode}=require('../electron/value_editor.js');

test('Only GTA VI uses the example slot names',()=>{
  assert.equal(slot('Grand Theft Auto VI (PPSA01547)','root/memory.dat'),'Autosave');
  assert.equal(slot('Grand Theft Auto VI','SARC0000'),'Manual save 1');
  assert.equal(slot('Grand Theft Auto VI','SARC0003.bak'),'SARC0003.bak');
  assert.equal(slot('Resident Evil 4','memory.dat'),'memory.dat');
  assert.equal(slot('Unknown title','SARC0000'),'SARC0000');
});

test('Pinned fields read signed and unsigned subarrays in either byte order',()=>{
  for(const type of ['u8','u16','u32','i8','i16','i32']){
    for(const order of ['le','be']){
      const n=type.startsWith('i')?-42:179;
      const bytes=new Uint8Array([4,2,1,...encode(n,type,order)]).subarray(2);
      assert.equal(read(bytes,{type,order,offset:1}),n);
      assert.throws(()=>read(bytes,{type,order,offset:2}));
      assert.throws(()=>read(bytes,{type,order,offset:-1}));
    }
  }
});
