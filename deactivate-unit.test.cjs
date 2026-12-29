const testPassword = require('node:crypto').randomBytes(24).toString('hex');
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'implanta-unit-test-'));
  const port = 18766;
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, NODE_ENV:'development', BOOTSTRAP_ADMIN_PASSWORD:testPassword, DEV_FRANCHISEE_PASSWORD:testPassword, DEV_ACCOUNTING_PASSWORD:testPassword, DATA_DIR:dir, UPLOAD_DIR:path.join(dir,'uploads'), PORT:String(port), DATABASE_URL:'', STORAGE_DRIVER:'local' }, stdio:'ignore' });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i=0;i<100;i++) { try { if ((await fetch(base+'/health')).ok) {ready=true;break;} } catch {} await new Promise(r=>setTimeout(r,100)); }
    assert.ok(ready);
    const login = await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@local',password:testPassword})});
    const session = await login.json();
    const headers = {'content-type':'application/json',cookie:login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; '),'x-csrf-token':session.csrfToken};
    const original = await (await fetch(base+'/api/state',{headers})).json();
    assert.ok(original.units.length > 0);
    const setup = await fetch(base+'/api/state',{method:'POST',headers,body:JSON.stringify({...original,units:[...original.units,{id:'test-unit-2',name:'Unidade de teste',active:true}],expectedExportedAt:original.exportedAt})});
    assert.equal(setup.status,200);
    const first = await setup.json();
    const unitId = first.units[0].id;
    const franchiseeLogin = await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'franqueado@local',password:testPassword})});
    assert.equal(franchiseeLogin.status,200);
    const franchisee = await franchiseeLogin.json();
    const franchiseeHeaders = {'content-type':'application/json',cookie:franchiseeLogin.headers.getSetCookie().map(v=>v.split(';')[0]).join('; '),'x-csrf-token':franchisee.csrfToken};
    const forbidden = await fetch(base+'/api/units/deactivate',{method:'POST',headers:franchiseeHeaders,body:JSON.stringify({unitId,expectedExportedAt:first.exportedAt})});
    assert.equal(forbidden.status,403);
    const request = expectedExportedAt => fetch(base+'/api/units/deactivate',{method:'POST',headers,body:JSON.stringify({unitId,expectedExportedAt})});
    assert.equal((await request('stale')).status,400);
    const response = await request(first.exportedAt);
    assert.equal(response.status,200);
    const result = await response.json();
    assert.equal(result.units.find(x => x.id === unitId).active,false);
    assert.deepEqual(result.units.slice(1),first.units.slice(1));
    for (const key of ['items','checklist','documents','users','itemPhotos']) assert.deepEqual(result[key],first[key],key);
    assert.equal((await request(result.exportedAt)).status,400);
    console.log('PASS: somente a unidade selecionada foi desativada; demais dados preservados e versões antigas rejeitadas');
  } finally { server.kill(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
