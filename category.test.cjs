const testPassword = require('node:crypto').randomBytes(24).toString('hex');
const {spawn}=require('node:child_process');
const {mkdtempSync}=require('node:fs');
const os=require('node:os'), path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
 const dir=mkdtempSync(path.join(os.tmpdir(),'implanta-category-'));
 const server=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,NODE_ENV:'development',BOOTSTRAP_ADMIN_PASSWORD:testPassword,DEV_FRANCHISEE_PASSWORD:testPassword,DEV_ACCOUNTING_PASSWORD:testPassword,DATABASE_URL:'',STORAGE_DRIVER:'local',DATA_DIR:dir,UPLOAD_DIR:path.join(dir,'uploads'),PORT:'18765'},stdio:'inherit'});
 const base='http://127.0.0.1:18765';
 try {
  let ready=false; for(let i=0;i<100;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));} assert.ok(ready);
  async function session(email,password){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password})});assert.equal(r.status,200);const v=await r.json();return {'content-type':'application/json',cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),'x-csrf-token':v.csrfToken};}
  const admin=await session('admin@local',testPassword), owner=await session('franqueado@local',testPassword);
  const create=()=>fetch(base+'/api/categories',{method:'POST',headers:admin,body:JSON.stringify({name:'Categoria Teste'})});
  assert.equal((await create()).status,201); assert.equal((await create()).status,409);
  assert.equal((await fetch(base+'/api/categories',{method:'POST',headers:owner,body:JSON.stringify({name:'Negada'})})).status,403);
  const state=await (await fetch(base+'/api/state',{headers:admin})).json(); assert.ok(state.categories.includes('Categoria Teste'));
  assert.equal((await fetch(base+'/api/state',{method:'POST',headers:admin,body:JSON.stringify({...state,expectedExportedAt:state.exportedAt})})).status,200);
  const after=await (await fetch(base+'/api/state',{headers:admin})).json(); assert.ok(after.categories.includes('Categoria Teste'));
  console.log('PASS: cadastro, duplicidade, permissão e persistência da categoria');
 } finally {server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
