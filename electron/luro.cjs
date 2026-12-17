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
async function verify(o,root) {
  const key = o.entryIds?.[0];
  if (!o.storage || !o.consoleManifest || o.uploadKind !== 'save' || o.entryIds.length !== 1 ||
      !/^[a-f0-9]{16}\/PPSA\d{5}$/i.test(key) || !supported(key.split('/')[1]) ||
      !/^[a-f0-9]{8}$/i.test(o.userId)) throw Error('Choose one downloaded Resident Evil PS5 save and its original owner.');
  const profile = consoleProfilePath(root,o.hostId);
  if(path.resolve(o.metadata) !== path.join(profile,'manifest.json')) throw Error('Console profile changed.');
  try {
    await promisify(execFile)(pythonBin(),['-m','poc.dt_luro',profile,key,o.userId.toLowerCase()],
      {cwd:workDir,windowsHide:true,env:{...process.env,PYTHONPATH:resourceRoot}});
  } catch {
    throw Error('Backup verification failed. Keep the console save. Check the original console, owner and unchanged download. Restore from your independent backup if needed.');
  }
}
module.exports={supported,verify};
