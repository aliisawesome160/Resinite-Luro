const fs = require('node:fs');
const path = require('node:path');
const {fetchRemote} = require('./proxy.cjs');

const REPO = 'aliisawesome160/Resinite-Luro';
const BASE = 'https://github.com/' + REPO + '/releases';
const API = 'https://api.github.com/repos/' + REPO + '/releases?per_page=100';
const ASSET = 'Resinite.Luro.Setup.exe';
const VERSION = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;

function compareVersions(left, right) {
  const parts = [left,right].map(input=>{
    const version=String(input).replace(/^v/,'');
    if(!VERSION.test(version)) throw Error('Invalid release version.');
    return version.split('.').map(Number);
  });
  for(let i=0;i<3;i++){
    const diff=parts[0][i]-parts[1][i];
    if(diff) return Math.sign(diff);
  }
  return 0;
}

function isUpdateUrl(url) {
  if(typeof url!=='string') return false;
  const tag=url.slice((BASE+'/download/').length).split('/')[0];
  return tag.startsWith('v') && VERSION.test(tag.slice(1)) && url===BASE+'/download/'+tag+'/'+ASSET;
}

function validRelease(r) {
  return r && !r.draft && typeof r.tag_name==='string' && r.tag_name.startsWith('v') &&
    VERSION.test(r.tag_name.slice(1)) && r.html_url===BASE+'/tag/'+r.tag_name;
}

async function checkForUpdates(currentVersion, {proxyUrl='',fetchImpl=(url,opts)=>fetchRemote(url,opts,proxyUrl)}={}) {
  const response=await fetchImpl(API,{
    headers:{Accept:'application/vnd.github+json','User-Agent':'Resinite-Luro-Updater'},
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)
  });
  if(!response.ok) throw Error('GitHub returned HTTP '+response.status);
  const data=await response.json();
  if(!Array.isArray(data)) throw Error('Unexpected GitHub response.');
  const releases=data.filter(validRelease).sort((a,b)=>compareVersions(b.tag_name,a.tag_name));
  if(!releases.length) throw Error('No published Resinite Luro releases found.');
  const latest=releases[0], tag=latest.tag_name;
  const available=compareVersions(tag,currentVersion)>0;
  const assets=(latest.assets||[]).filter(item=>item?.name===ASSET && item.state==='uploaded');
  const asset=assets[0];
  if(available && (assets.length!==1 || !isUpdateUrl(asset.browser_download_url) ||
      asset.browser_download_url!==BASE+'/download/'+tag+'/'+ASSET ||
      !/^sha256:[a-f0-9]{64}$/i.test(asset.digest) ||
      !Number.isSafeInteger(asset.size)||asset.size<=0||asset.size>1024**3))
    throw Error('The new release has no verified Windows installer yet. Try again later.');
  return {
    currentNotes:String(releases.find(r=>r.tag_name==='v'+currentVersion)?.body||'').trim().slice(0,16000),
    currentVersion,latestVersion:tag.slice(1),updateAvailable:available,
    releaseNotes:String(latest.body||'').slice(0,16000),preview:Boolean(latest.prerelease),
    downloadUrl:asset?.browser_download_url,releaseUrl:latest.html_url,
    assetName:asset?.name,assetDigest:asset?.digest,assetSize:asset?.size,
    installKind:'installer',backgroundInstall:available,downloadMatched:available,systemLabel:'Windows x64',
  };
}

// The NSIS uninstaller removes its entire install directory. Do not silently
// update unpacked copies, mixed project folders or folders containing saves.
function checkInstall(exe,storage) {
  const dir=path.dirname(exe);
  const relative=path.relative(dir,path.resolve(storage));
  if(!relative || (!path.isAbsolute(relative) && relative!=='..' && !relative.startsWith('..'+path.sep)))
    throw Error('Move save storage outside the application folder before updating.');
  const manifest=path.join(dir,'resources','install-files.json');
  const io=process.versions.electron ? require('original-fs') : fs;
  if(path.basename(exe)!=='Resinite Luro.exe' || !io.existsSync(path.join(dir,'Uninstall Resinite Luro.exe')))
    throw Error('Use the Windows installer to enable automatic updates.');
  if (!io.existsSync(manifest)) throw Error('Missing installation inventory. Reinstall from GitHub.');
  const expected=new Map(JSON.parse(io.readFileSync(manifest,'utf8')));
  function visit(folder) {
    for (const item of io.readdirSync(folder,{withFileTypes:true})) {
      const file=path.join(folder,item.name);
      const key=path.relative(dir,file).split(path.sep).join('/');
      if (item.isSymbolicLink() || expected.get(key)!==(item.isDirectory()?'dir':item.isFile()?'file':'unsupported'))
        throw Error('Extra files detected in the installation folder. Move personal files elsewhere before updating.');
      if(item.isDirectory()) visit(file);
    }
  }
  visit(dir);
}

async function failedAttempt(root,version) {
  const dirs=await fs.promises.readdir(root,{withFileTypes:true}).catch(e=>{if(e.code==='ENOENT')return [];throw e});
  for(const dir of dirs){
    if(!dir.isDirectory()||!/^pending-[a-z0-9]+$/i.test(dir.name))continue;
    try {
      const data=JSON.parse(await fs.promises.readFile(path.join(root,dir.name,'version.json'),'utf8'));
      if(data.version===version)return true;
    } catch {}
  }
  return false;
}
module.exports={checkForUpdates,compareVersions,isUpdateUrl,checkInstall,failedAttempt};
