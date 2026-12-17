const fs = require('node:fs');
const {randomUUID, createHash} = require('node:crypto');

function checksum(text) {
  return createHash('sha256').update(text).digest('hex');
}

function readSettingsFile(file) {
  let failure;
  for (const source of [file, file+'.bak']) {
    try {
      const data = fs.readFileSync(source,'utf8');
      if (!data.startsWith('; Luro checksum ')) {
        // Previous releases used plain INI without a checksum.
        if (source===file && !fs.existsSync(file+'.bak') && /^[a-zA-Z]+=/m.test(data) && !data.includes('\0')) return data;
      } else {
        const body = data.slice(data.indexOf('\n')+1);
        if (data === '; Luro checksum '+checksum(body)+'\n'+body) return body;
      }
      failure = Error('Damaged settings. Keep both configuration files for recovery.');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  if (failure) throw failure;
  return '';
}

function replace(file,data) {
  const temp=file+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(temp,data,{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(temp,file);
  } finally {
    fs.rmSync(temp,{force:true});
  }
}

function writeSettingsFile(file,text) {
  const data='; Luro checksum '+checksum(text)+'\n'+text;
  // Mirror the latest state so disconnecting also clears the backup credential.
  replace(file,data);
  replace(file+'.bak',data);
}
module.exports={readSettingsFile,writeSettingsFile};
