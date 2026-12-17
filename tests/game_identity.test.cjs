const assert=require('node:assert/strict');
const test=require('node:test');
const {titleName,supported,consoleSaves}=require('../electron/titles.cjs');
const {fileGame,pathId}=require('../electron/game_identity.js');

test('real PS5 catalog keeps GTA VI distinct from GTA V, demos and other titles',()=>{
  assert.equal(titleName('ppsa01547_00'),'Grand Theft Auto VI');
  assert.equal(titleName('PPSA01721'),'Grand Theft Auto V');
  assert.equal(titleName('not-a-game'),'Unknown title');
  const entries=['PPSA01547','PPSA01721','PPSA13656','PPSA07411','PPSA30803','PPSA01547_00'].map(title=>({kind:'save',title}));
  entries.push({kind:'other',title:'PPSA01547'});
  assert.deepEqual(consoleSaves(entries).map(e=>titleName(e.title)),['Grand Theft Auto VI','Resident Evil 4','Resident Evil Requiem']);
});
test('regional names preserve the game and edition',()=>{
  for(const [id,name] of Object.entries({PPSA04288:'Resident Evil 2',PPSA07412:'Resident Evil 4',PPSA07413:'Resident Evil 4 (BIOHAZARD RE:4)',PPSA01556:'Resident Evil Village',PPSA31246:'Resident Evil Requiem'})){
    assert.equal(titleName(id),name);
    assert(supported(id));
  }
  assert(!supported('PPSA13656'));
});
test('no filename guesses or conflicting folder IDs',()=>{
  assert.equal(pathId('Grand Theft Auto VI/sample.bin'),'');
  assert.equal(pathId('PPSA07411/ppsa01547.bin'),'');
  assert.equal(pathId('PPSA07411/ppsa07411_00.bin'),'PPSA07411');
  assert.equal(pathId('file-PPSA015470.bin'),'');
});
test('same filename in different game folders uses the matching save',()=>{
  const saves=['PPSA01547','PPSA07411'].map((titleId,i)=>({titleId,gameName:titleName(titleId),label:'slot'+i}));
  assert.equal(fileGame({saves},'slot0/data.bin'),'Grand Theft Auto VI (PPSA01547)');
  assert.equal(fileGame({saves},'slot1/data.bin'),'Resident Evil 4 (PPSA07411)');
  assert.equal(fileGame({saves},'slot10/data.bin'),'Unknown title');
  assert.equal(fileGame({saves,batchError:'invalid'},'slot0/data.bin'),'Unknown title');
  assert.equal(fileGame(saves[1],'data.bin'),'Resident Evil 4 (PPSA07411)');
});
