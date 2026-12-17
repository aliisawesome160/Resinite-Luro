const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {readSettingsFile,writeSettingsFile} = require('../electron/settings_file.cjs');
const {cleanUpdates} = require('../electron/background_update.cjs');

function temporary(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'luro-reliability-'));
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  return dir;
}

test('old INI migrates, damaged settings recover, disconnect refreshes both copies',t=>{
  const file=path.join(temporary(t),'config.ini');
  const old='; GarlicTransfer settings\noutput=C:\\My Saves\n';
  assert.equal(readSettingsFile(file),'');
  fs.writeFileSync(file,old);
  assert.equal(readSettingsFile(file),old);
  writeSettingsFile(file,old+'workerKey=protected:example\n');
  writeSettingsFile(file,old);
  assert(!fs.readFileSync(file+'.bak','utf8').includes('protected:example'));
  for (const damage of ['','; Luro','corrupt','output=partial',fs.readFileSync(file,'utf8').slice(0,-3)]) {
    fs.writeFileSync(file,damage);
    assert.equal(readSettingsFile(file),old);
  }
  fs.unlinkSync(file);
  assert.equal(readSettingsFile(file),old);
  fs.writeFileSync(file+'.bak','');
  assert.throws(()=>readSettingsFile(file),/Damaged/);
});

test('interrupted replace keeps prior settings and removes temporary file',t=>{
  const dir=temporary(t), file=path.join(dir,'config.ini');
  writeSettingsFile(file,'uiLanguage=en\n');
  const original=fs.renameSync;
  t.mock.method(fs,'renameSync',(src,target)=>{
    if(target===file) throw Error('simulated interruption');
    return original(src,target);
  });
  assert.throws(()=>writeSettingsFile(file,'uiLanguage=auto\n'),/interruption/);
  assert.equal(readSettingsFile(file),'uiLanguage=en\n');
  assert.deepEqual(fs.readdirSync(dir).sort(),['config.ini','config.ini.bak']);
});

test('cleanup removes old incomplete or corrupt downloads but preserves fresh or mixed folders',async t=>{
  const dir=temporary(t);
  for (const name of ['pending-abc123','pending-stale1','pending-new123','pending-mixed1','unrelated']) {
    const folder=path.join(dir,name);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder,'update.exe'),'partial');
    if (name==='pending-stale1') fs.writeFileSync(path.join(folder,'version.json'),'{');
    if (name==='pending-mixed1') fs.writeFileSync(path.join(folder,'personal.txt'),'preserve');
    if (name!=='pending-new123') fs.utimesSync(folder,1,1);
  }
  await cleanUpdates(dir,'0.5.1');
  assert.deepEqual(fs.readdirSync(dir).sort(),['pending-mixed1','pending-new123','unrelated']);
});
