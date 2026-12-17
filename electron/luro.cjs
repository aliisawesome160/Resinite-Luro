const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const path = require('node:path');
const {titleName} = require('./titles.cjs');
const {consoleProfilePath} = require('./folder_paths.js');
const {pythonBin,resourceRoot,workDir} = require('./paths.cjs');
function supported(id) {
  return /^PPSA\d{5}$/.test(id) && /resident evil|biohazard/i.test(titleName(id)) &&
    !/demo|trial|maiden|resistance|re:verse/i.test(titleName(id));
}
const {app,safeStorage}=require('electron');
const {receipts}=require('./luro_return.cjs');
const store=()=>receipts(path.join(app.getPath('userData'),'signed-results'),safeStorage);
async function readVerified(root,host,key,user) {
  if(!/^[a-f0-9]{16}\/PPSA\d{5}$/i.test(key) || !supported(key.split('/')[1]))
    throw Error('Select a downloaded Resident Evil PS5 title.');
  const profile=consoleProfilePath(root,host);
  try {
    const args=['-m','poc.dt_luro','inventory',profile,key];
    if(user) args.push(user);
    const {stdout}=await promisify(execFile)(pythonBin(),args,
      {cwd:workDir,windowsHide:true,env:{...process.env,PYTHONPATH:resourceRoot}});
    const record=JSON.parse(stdout);
    const changed=await store().verify(record);
    return {record,changed};
  } catch {
    throw Error('Cannot verify the original or GarlicSaves result. Keep the console save. Check the source console, account and files. Restore the independent backup if needed.');
  }
}
async function verify(o,root) {
  if (!o.storage || !o.consoleManifest || o.uploadKind !== 'save' || !Array.isArray(o.entryIds) ||
      o.entryIds.length !== 1 || !/^[a-f0-9]{8}$/i.test(o.userId)) throw Error('Choose one downloaded save and its original owner.');
  const profile=consoleProfilePath(root,o.hostId);
  if(path.resolve(o.metadata) !== path.join(profile,'manifest.json')) throw Error('Console profile changed.');
  return readVerified(root,o.hostId,o.entryIds[0],o.userId.toLowerCase());
}
module.exports={supported,verify,readVerified,store};
