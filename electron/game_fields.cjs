const {spawn}=require('node:child_process');

exports.inspect=({python,resourceRoot,workDir},request)=>new Promise((resolve,reject)=>{
  const child=spawn(python,['-B','-m','poc.dt_game'],{
    cwd:workDir,windowsHide:true,env:{...process.env,PYTHONPATH:resourceRoot}
  });
  const timer=setTimeout(()=>child.kill(),25000);
  let output='';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{
    output+=chunk;
    if(output.length>14*1024*1024)child.kill();
  });
  child.stderr.resume();
  child.stdin.on('error',()=>child.kill());
  child.once('error',reject);
  child.once('close',code=>{
    clearTimeout(timer);
    try{
      if(code!==0)throw Error();
      resolve(JSON.parse(output));
    }catch{reject(Error('The local save reader could not finish.'))}
  });
  child.stdin.end(JSON.stringify(request));
});
