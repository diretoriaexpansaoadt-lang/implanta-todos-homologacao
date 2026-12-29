const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const schedule = require('./schedule');

test('registra, preserva e corrige inauguração sem concluir implantação', async () => {
  const dir=mkdtempSync(path.join(os.tmpdir(),'implanta-opening-'));
  const pass=crypto.randomBytes(24).toString('hex'), port=18772, base=`http://127.0.0.1:${port}`;
  const server=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,NODE_ENV:'development',DATABASE_URL:'',DATA_DIR:dir,UPLOAD_DIR:path.join(dir,'uploads'),PORT:String(port),BOOTSTRAP_ADMIN_PASSWORD:pass,DEV_FRANCHISEE_PASSWORD:pass,SESSION_SECRET:crypto.randomBytes(32).toString('hex')},stdio:'ignore'});
  async function login(email) { const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:pass})}); assert.equal(res.status,200); const body=await res.json(); return {'content-type':'application/json',cookie:res.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),'x-csrf-token':body.csrfToken}; }
  async function state(headers) { return (await fetch(base+'/api/state',{headers})).json(); }
  async function put(headers,unitId,date,version) { return fetch(base+'/api/units/opening',{method:'PUT',headers,body:JSON.stringify({unitId,actualOpeningDate:date,expectedExportedAt:version})}); }
  try {
    let ready=false; for(let i=0;i<100;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));} assert.ok(ready);
    const admin=await login('admin@local'), owner=await login('franqueado@local');
    let current=await state(admin); const unitId=current.units[0].id, date=schedule.shift(schedule.today(),-1);
    assert.equal((await put(owner,unitId,date,current.exportedAt)).status,403);
    assert.equal((await put(admin,unitId,'2999-01-01',current.exportedAt)).status,400);
    assert.equal((await put(admin,unitId,'2024-02-30',current.exportedAt)).status,400);
    const noCsrf={...admin}; delete noCsrf['x-csrf-token']; assert.equal((await put(noCsrf,unitId,date,current.exportedAt)).status,403);
    const response=await put(admin,unitId,date,current.exportedAt); assert.equal(response.status,200);
    const saved=await response.json(); assert.equal(saved.units[0].actualOpeningDate,date); assert.ok(!saved.units[0].implementationArchivedAt);
    assert.equal((await put(admin,unitId,date,current.exportedAt)).status,409);
    const ownerState=await state(owner); assert.equal(ownerState.units[0].actualOpeningDate,date);
    const oldClient={...saved,units:saved.units.map(({actualOpeningDate,...unit})=>unit)};
    const oldSave=await fetch(base+'/api/state',{method:'POST',headers:admin,body:JSON.stringify({...oldClient,expectedExportedAt:saved.exportedAt})}); assert.equal(oldSave.status,200);
    current=await oldSave.json(); assert.equal(current.units[0].actualOpeningDate,date);
    const attempted={...current,units:current.units.map(unit=>({...unit,actualOpeningDate:''}))};
    const spoof=await fetch(base+'/api/state',{method:'POST',headers:admin,body:JSON.stringify({...attempted,expectedExportedAt:current.exportedAt})}); assert.equal(spoof.status,200);
    current=await spoof.json(); assert.equal(current.units[0].actualOpeningDate,date);
    const cleared=await put(admin,unitId,'',current.exportedAt); assert.equal(cleared.status,200); assert.equal((await cleared.json()).units[0].actualOpeningDate,'');
  } finally { const done=new Promise(r=>server.once('exit',r)); server.kill(); await done; rmSync(dir,{recursive:true,force:true}); }
});
