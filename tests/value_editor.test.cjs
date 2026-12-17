const test=require('node:test');
const assert=require('node:assert/strict');
const {encode,matches,change}=require('../electron/value_editor.js');
const {parse,formatHex}=require('../electron/editor_bytes.js');
test('integer formats preserve signed ranges and byte order',()=>{
  assert.deepEqual([...encode(-2,'i16','le')],[254,255]);
  assert.deepEqual([...encode(256,'u32','be')],[0,0,1,0]);
  for(const [type,min,max] of [['u8',0,255],['i8',-128,127],['u16',0,65535],['i16',-32768,32767],['u32',0,4294967295],['i32',-2147483648,2147483647]]){
    for(const value of [min,max])assert.doesNotThrow(()=>encode(value,type,'le'));
    for(const value of [min-1,max+1,'','1.5','2e3'])assert.throws(()=>encode(value,type,'le'));
  }
});
test('duplicate matches edit only the chosen location and leave original untouched',()=>{
  const bytes=Uint8Array.of(9,250,0,7,250,0);
  const pattern=encode(250,'u16','le');
  assert.deepEqual(matches(bytes,pattern),[1,4]);
  const edited=change(bytes,4,pattern,encode(300,'u16','le'));
  assert.deepEqual([...parse(formatHex(edited,4096),'hex')],[9,250,0,7,44,1]);
  assert.equal(bytes[4],250);
  assert.throws(()=>change(edited,4,pattern,pattern));
  assert.throws(()=>change(bytes,5,pattern,pattern));
  assert.throws(()=>change(bytes,1,pattern,encode(1,'u8','le')));
});
test('overlapping matches and display cap',()=>{
  const pattern=encode(0,'u16','be');
  assert.deepEqual(matches(new Uint8Array(3),pattern),[0,1]);
  assert.equal(matches(new Uint8Array(5000),pattern).length,101);
});
