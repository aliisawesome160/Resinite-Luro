const fs=require('fs'), {app}=require('electron'),path=require('path');
app.setPath('userData',path.resolve('.luro-smoke'));
const file=path.resolve('.luro-smoke','fixture.ini');
const src=fs.readFileSync('electron/config.cjs','utf8').replace(/const configPath =[\s\S]*?;\r?\n/,'const configPath = '+JSON.stringify(file)+';\n');
const config={exports:{}};
new Function('require','module','__dirname',src)(require('node:module').createRequire(path.resolve('electron/config.cjs')),config,path.resolve('electron'));
require.cache[require.resolve('./electron/config.cjs')]=config;
require('./electron/device_auth.cjs').authorizeDevice=async({onPending})=>{
 onPending({userCode:'sample',verificationUri:'https://garlicsaves.com',expiresIn:300});
 return {installationId:'test-only',workerKey:'dummy-sample-credential',authorizedUser:'sample'};
};
function report(message){fs.writeFileSync('.luro-smoke/auth-result.txt',message);app.exit(message==='PASS'?0:1)}
app.on('browser-window-created',(e,w)=>w.webContents.once('did-finish-load',()=>setTimeout(async()=>{
 try{
 await w.webContents.executeJavaScript("document.getElementById('linkStart').click()");
 await new Promise(r=>setTimeout(r,1600));
 if(!fs.existsSync(file))return report('No credential written');
 if(fs.readFileSync(file,'utf8').includes('dummy-sample-credential'))return report('Unprotected credential');
 if(config.exports.loadSettings().workerKey!=='dummy-sample-credential')return report('Readback failed');
 if(!await w.webContents.executeJavaScript("!document.getElementById('linkForget').hidden")) return report('User interface did not update');
 await w.webContents.executeJavaScript('window.saveTransfer.forgetAuthorization()');
 if(config.exports.loadSettings().workerKey)return report('Credential retained');
 report('PASS');
 }catch(err){report(err.name)}
},1800)));
setTimeout(()=>report('timeout'),14000);
require('./electron/main.cjs')
