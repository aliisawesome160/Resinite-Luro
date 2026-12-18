const test=require('node:test');
const assert=require('node:assert/strict');
const {publishedFiles,find,editable}=require('../electron/edit_download.js');
const account='1234567890abcdef', title='PPSA01547';
const batch=[{account,title,files:['current','second']}];
const entry={owner:account,title,storage:true,id:account+'/'+title,localSource:'pc',
  files:['current','old','second'].map(file=>({file,size:10,modifiedAt:20}))};
const inventory={root:'test',entries:[entry,{...entry,owner:'2222222222222222'},
  {...entry,title:'PPSA01234'},{...entry,storage:false}]};
test('Only published files from the downloaded game and account appear',()=>{
  assert.deepEqual(publishedFiles(batch,inventory).map(s=>s.file.file),['current','second']);
  assert.deepEqual(publishedFiles(batch,{...inventory,entries:[entry,entry]}),[]);
  assert.deepEqual(publishedFiles([],inventory),[]);
});
test('Reject changed or relocated copies at transfer completion',()=>{
  const choice=publishedFiles(batch,inventory)[0];
  assert.ok(find(choice,inventory));
  assert.ok(!find(choice,{...inventory,root:'another'}));
  for(const change of [{size:2},{modifiedAt:99},{file:'another'}]){
    assert.ok(!find(choice,{...inventory,entries:[{...entry,files:[{...choice.file,...change}]}]}));
  }
});
test('Skip metadata and read-only files when choosing an editor target',()=>{
  assert.deepEqual([{path:'sce_sys/param.sfo'},{path:'root/sce_sys/icon0.png'},{readOnly:true},{protected:true},{path:'slot.bin'}].filter(editable),[{path:'slot.bin'}]);
});
