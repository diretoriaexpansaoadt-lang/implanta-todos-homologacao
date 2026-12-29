const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { hashPassword } = require('./lib/security');

test('conta existente e primeiro acesso pendente sobrevivem à inicialização', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'implanta-auth-'));
  const pass = crypto.randomBytes(24).toString('hex');
  const state = { exportedAt:new Date().toISOString(), items:[], categories:[], units:[], checklist:{}, documents:{},
    users:[{id:'admin-test', name:'Administrador de teste', email:'admin@example.test', role:'Administrador', active:true, passwordHash:hashPassword(pass)},
      {id:'pending-test', name:'Pendente de teste', email:'pending@example.test', role:'Franqueado', active:true, mustChangePassword:true}],
    documentGuidance:{}, itemPhotos:{}, notifications:[], milestones:{}, authTokens:{} };
  writeFileSync(path.join(dir,'app-state.json'),JSON.stringify(state));
  const port = 18771, base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,NODE_ENV:'development',DATABASE_URL:'',DATA_DIR:dir,UPLOAD_DIR:path.join(dir,'uploads'),PORT:String(port),PUBLIC_APP_URL:'https://example.com',SESSION_SECRET:crypto.randomBytes(32).toString('hex')},stdio:'ignore'});
  try {
    let ready=false;
    for(let i=0;i<100;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
    assert.ok(ready);
    const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.test',password:pass})});
    assert.equal(login.status,200);
    const session=await login.json();
    const headers={'content-type':'application/json',cookie:login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; '),'x-csrf-token':session.csrfToken};
    const after=await (await fetch(base+'/api/state',{headers})).json();
    assert.equal(after.users.find(u=>u.id==='pending-test').mustChangePassword,true);
    const invite=await fetch(base+'/api/users/pending-test/first-access',{method:'POST',headers,body:'{}'});
    assert.equal(invite.status,200);
    assert.ok((await invite.json()).link);
  } finally { const exited=new Promise(r=>server.once('exit',r)); server.kill(); await exited; rmSync(dir,{recursive:true,force:true}); }
});
