const fs=require('node:fs');
const path=require('node:path');

function inventory(root) {
  const entries = new Map();
  function visit(dir) {
    for (const item of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,item.name);
      const key=path.relative(root,file).split(path.sep).join('/');
      if (!item.isFile() && !item.isDirectory()) throw Error('Unexpected build entry '+key);
      if (/[=\r\n]/.test(key)) throw Error('Unsupported installer path '+key);
      entries.set(key,item.isDirectory()?'dir':'file');
      if (item.isDirectory()) visit(file);
      // Earlier installations can contain interpreter-generated caches.
      if (key.endsWith('.py')) {
        const cache=path.posix.join(path.posix.dirname(key),'__pycache__');
        entries.set(cache,'dir');
        entries.set(cache+'/'+path.basename(key,'.py')+'.cpython-312.pyc','file');
      }
    }
  }
  visit(root);
  // NSIS adds the uninstaller and its Programs and Features icon after packing.
  for (const name of ['Uninstall Resinite Luro.exe','uninstallerIcon.ico','resources/elevate.exe','resources/install-files.json'])
    entries.set(name,'file');
  return entries;
}

function writeInventory(root) {
  const entries=inventory(root);
  const ini=['[files]',...Array.from(entries,([key,type])=>'\\'+key.replaceAll('/','\\')+'='+type)];
  fs.writeFileSync(path.join(__dirname,'install-files.ini'),ini.join('\r\n')+'\r\n');
  fs.writeFileSync(path.join(root,'resources','install-files.json'),JSON.stringify([...entries]));
}
module.exports={inventory,writeInventory};
