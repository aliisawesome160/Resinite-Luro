const {test}=require('node:test');
const assert=require('node:assert/strict');
const {authorizeDevice}=require('../electron/device_auth.cjs');
const serverUrl='https://garlicsaves.com';
const fake={device_code:'placeholder', user_code:'sample',verification_uri:serverUrl+'/test',interval:3,expires_in:600};
const response=(status,body)=>new Response(JSON.stringify(body),{status});
test('browser fallback, pending, throttling and approval',async()=>{
 const replies=[response(200,fake),response(202,{status:'authorization_pending'}),new Response('',{status:429}),response(200,{status:'authorized',worker_key:'fixture',installation_id:'test'})];
 let shown=false;
 const result=await authorizeDevice({serverUrl,openExternal:async()=>{throw Error()},onBrowserOpenFailed:()=>shown=true,
 sleep:async()=>{},fetchImpl:async(url,options)=>{assert.equal(options.redirect,'error');assert.equal(new URL(url).origin,serverUrl);return replies.shift()}});
 assert.equal(result.installationId,'test');assert.ok(shown);assert.equal(replies.length,0);
});
test('rejects third-party approval pages before opening them',async()=>{
 await assert.rejects(authorizeDevice({serverUrl,fetchImpl:async()=>response(200,{...fake,verification_uri:'https://example.org'})}),/unsafe/);
});
test('cancelling closes polling before token exchange',async()=>{
 const c=new AbortController();
 let calls=0;
 await assert.rejects(authorizeDevice({serverUrl,signal:c.signal,sleep:async()=>c.abort(),fetchImpl:async()=>{calls++;return response(200,fake)}}),{name:'AbortError'});
 assert.equal(calls,1);
});
