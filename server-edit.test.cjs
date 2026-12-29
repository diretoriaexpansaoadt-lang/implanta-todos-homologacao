const testPassword = require('node:crypto').randomBytes(24).toString('hex');
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'implanta-edit-test-'));
  const port = 18764;
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, NODE_ENV:'development', BOOTSTRAP_ADMIN_PASSWORD:testPassword, DEV_FRANCHISEE_PASSWORD:testPassword, DEV_ACCOUNTING_PASSWORD:testPassword, DATA_DIR:dir, UPLOAD_DIR:path.join(dir,'uploads'), PORT:String(port), DATABASE_URL:'', STORAGE_DRIVER:'local' }, stdio:'inherit' });
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i=0;i<100;i++) { try { if ((await fetch(base+'/health')).ok) {ready=true;break;} } catch {} await new Promise(r=>setTimeout(r,100)); }
    assert.ok(ready, 'servidor iniciado');
    const login = await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@local',password:testPassword})});
    assert.equal(login.status,200);
    const session = await login.json();
    const cookies = login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
    const headers = {'content-type':'application/json',cookie:cookies,'x-csrf-token':session.csrfToken};
    const first = await (await fetch(base+'/api/state',{headers})).json();
    assert.ok(first.items.length && first.units.length);
    const id = first.items[0].id, unitId = first.units[0].id;
    const oldName = first.items[0].item ?? first.items[0].Item;
    const edited = await fetch(base+'/api/items/edit',{method:'POST',headers,body:JSON.stringify({itemId:id,unitId,scope:'future',changes:{item:'Nome futuro de teste'}})});
    assert.equal(edited.status,200);
    const after = await edited.json();
    assert.equal(after.items.find(x=>x.id===id).item,'Nome futuro de teste');
    assert.equal(after.checklist[`${unitId}::${id}`].item,oldName);
    assert.equal(after.items.length, first.items.length);
    const stale = await fetch(base+'/api/state',{method:'POST',headers,body:JSON.stringify({...first,expectedExportedAt:first.exportedAt})});
    assert.equal(stale.status,409);
    const now = await (await fetch(base+'/api/state',{headers})).json();
    assert.equal(now.items.find(x=>x.id===id).item,'Nome futuro de teste');
    console.log('PASS: API preserva unidade existente e rejeita salvamento desatualizado');
  } finally { server.kill(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
